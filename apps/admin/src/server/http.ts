import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import fastify from 'fastify';
import staticFiles from '@fastify/static';
import { z } from 'zod';
import { articleLimit, imageLimit, imageMime, slugSchema } from '../../../../shared/content.ts';
import { readPublicPosts } from '../../../../shared/articles.ts';
import { createDraft, draftIdSchema, draftImage, listDrafts, putImage, readDraft, trashDraft, writeDraft } from './drafts.ts';
import { gitStatus, optionalGit, remoteInfo } from './git.ts';
import { previewMarkdown } from './preview.ts';
import { publishing } from './publish.ts';

const rawSchema = z.string().max(articleLimit);
const revSchema = z.string().regex(/^[0-9a-f]{64}$/);
const draftInput = z.strictObject({ raw: rawSchema, revision: revSchema });
const draftParams = z.strictObject({ id: draftIdSchema });
const tokenInput = z.strictObject({ token: z.uuid() });

export async function createAdmin(root: string, port: number, ui?: string) {
  const app = fastify({ bodyLimit: articleLimit * 2 + 10_000, requestTimeout: 30_000 });
  const expectedHost = `127.0.0.1:${port}`;
  const csrf = randomBytes(32).toString('hex');
  const publish = publishing(root);
  const writing = new Set<string>();
  const uploading = new Set<string>();

  app.addHook('onRequest', async (request, reply) => {
    reply.headers({
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    if (request.headers.host !== expectedHost) return reply.code(403).send({ error: 'Invalid Host header.' });
    const origin = request.headers.origin;
    if ((origin && origin !== `http://${expectedHost}`) || ['cross-site', 'same-site'].includes(request.headers['sec-fetch-site'] ?? '')) {
      return reply.code(403).send({ error: 'Invalid request origin.' });
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      const supplied = request.headers['x-archive-csrf'];
      if (origin !== `http://${expectedHost}` || typeof supplied !== 'string' || Buffer.byteLength(supplied) !== csrf.length ||
        !timingSafeEqual(Buffer.from(supplied), Buffer.from(csrf))) {
        return reply.code(403).send({ error: 'Invalid CSRF token or origin.' });
      }
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    const status = (error as { statusCode?: number }).statusCode;
    const message = error instanceof z.ZodError ? error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n')
      : error instanceof Error && !('stderr' in error) ? error.message : 'Local operation failed.';
    reply.code(status && status >= 400 && status < 500 ? status : 400).send({ error: message });
  });

  app.addContentTypeParser(/^image\/(?:png|jpeg|webp)$/, { parseAs: 'buffer', bodyLimit: imageLimit }, (_req, body, done) => done(null, body));

  app.get('/api/session', async () => ({ csrf }));
  app.get('/api/dashboard', async () => {
    const [posts, drafts, git, pending, files] = await Promise.all([
      readPublicPosts(root), listDrafts(root), gitStatus(root), publish.pending(),
      optionalGit(root, ['ls-files', '-z', '--', 'content/posts']),
    ]);
    const tracked = new Set(files.split('\0'));
    const published = posts.filter(({ data }) => !data.draft)
      .map(({ data, modified, filename }) => ({ ...data, modified, tracked: tracked.has(`content/posts/${filename}`) }));
    return { published, drafts, git, pending };
  });
  app.get('/api/remote', async () => {
    const [status, remote] = await Promise.all([gitStatus(root), remoteInfo(root)]);
    return { state: status.head === remote.remoteHead ? 'Synchronized' : 'HEAD differs from origin', ...remote };
  });
  app.post('/api/drafts', async (request) => {
    const { sourceSlug } = z.strictObject({ sourceSlug: slugSchema.optional() }).parse(request.body);
    const key = sourceSlug ? `create:${sourceSlug}` : undefined;
    if (key && writing.has(key)) throw new Error('An edit draft is already being created.');
    if (key) writing.add(key);
    try { return await createDraft(root, sourceSlug); }
    finally { if (key) writing.delete(key); }
  });
  app.get('/api/drafts/:id', async ({ params }) => readDraft(root, draftParams.parse(params).id));
  app.put('/api/drafts/:id', async (request) => {
    const { id } = draftParams.parse(request.params);
    const { raw, revision } = draftInput.parse(request.body);
    if (writing.has(id)) throw new Error('This draft is already being saved.');
    writing.add(id);
    try { return await writeDraft(root, id, raw, revision); }
    finally { writing.delete(id); }
  });
  app.delete('/api/drafts/:id', async (request) => {
    const { id } = draftParams.parse(request.params);
    const { revision } = z.strictObject({ revision: revSchema }).parse(request.body);
    if (writing.has(id) || uploading.has(id)) throw new Error('This draft is being saved. Try again in a moment.');
    writing.add(id);
    try { await trashDraft(root, id, revision); }
    finally { writing.delete(id); }
    return { trashed: true };
  });
  app.post('/api/drafts/:id/preview', async (request) => {
    const { id } = draftParams.parse(request.params);
    const { raw } = z.strictObject({ raw: rawSchema }).parse(request.body);
    await readDraft(root, id);
    return { html: await previewMarkdown(id, raw) };
  });
  app.post('/api/drafts/:id/images', { bodyLimit: imageLimit }, async (request) => {
    const { id } = draftParams.parse(request.params);
    if (!Buffer.isBuffer(request.body)) throw new Error('Expected a PNG, JPEG or WebP image.');
    const fileHeader = z.string().max(512).parse(request.headers['x-file-name']);
    if (uploading.has(id)) throw new Error('An image is already uploading. Try again in a moment.');
    uploading.add(id);
    try {
      const name = await putImage(root, id, request.body, request.headers['content-type'] ?? '', decodeURIComponent(fileHeader));
      return { name };
    } finally { uploading.delete(id); }
  });
  app.get('/api/drafts/:id/images/:slug/:file', async (request, reply) => {
    const { id, slug, file } = z.object({ id: draftIdSchema, slug: slugSchema, file: z.string() }).parse(request.params);
    const path = await draftImage(root, id, slug, file);
    if (!path) return reply.code(404).send();
    return reply.type(imageMime[file.split('.').at(-1)!]).send(await readFile(path));
  });
  app.post('/api/publish/prepare', async (request) => {
    const { id, revision } = z.strictObject({ id: draftIdSchema, revision: revSchema }).parse(request.body);
    return publish.prepare(id, revision);
  });
  app.post('/api/publish/prepare-delete', async ({ body }) => {
    const { slug } = z.strictObject({ slug: slugSchema }).parse(body);
    return publish.prepareDeletion(slug);
  });
  app.post('/api/publish/confirm', async ({ body }) => publish.confirm(tokenInput.parse(body).token));
  app.post('/api/publish/retry', async ({ body }) => publish.retry(tokenInput.parse(body).token));

  if (ui) await app.register(staticFiles, { root: ui, cacheControl: false, index: 'index.html' });
  return app;
}
