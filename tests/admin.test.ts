import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAdmin } from '../apps/admin/src/server/http.ts';
import { createDraft, putImage, readDraft, writeDraft } from '../apps/admin/src/server/drafts.ts';
import { git } from '../apps/admin/src/server/git.ts';
import { publishing } from '../apps/admin/src/server/publish.ts';
import { previewMarkdown } from '../apps/admin/src/server/preview.ts';
import { readMarkdown, writeMarkdown } from '../shared/content.ts';
import { statIfExists } from '../shared/files.ts';
import { projectFixture, temporary } from './helpers.ts';

const post = {
  title: 'A reviewed publication', slug: 'a-reviewed-publication', description: 'Example.',
  date: '2026-12-10', category: 'Testing', tags: ['workflow'], language: 'en', draft: true,
};

async function repository(t: Parameters<typeof projectFixture>[0], full = false) {
  const fixture = full ? await projectFixture(t) : await temporary(t).then(async (temp) => {
    const root = join(temp, 'project');
    await mkdir(join(root, 'content/posts'), { recursive: true });
    await writeFile(join(root, 'content/posts/README.txt'), 'Fixture\n');
    await writeFile(join(root, '.gitignore'), '.local-drafts/\n');
    return { temp, root };
  });
  const { root, temp } = fixture;
  const origin = join(temp, 'origin.git');
  await git(temp, ['init', '--bare', '-b', 'main', origin]);
  await git(root, ['init', '-b', 'main']);
  await git(root, ['config', 'user.email', 'fixture@example.test']);
  await git(root, ['config', 'user.name', 'Test Fixture']);
  await git(root, ['add', '--', '.gitignore', 'content', ...(full ? ['apps', 'assets', 'shared', 'scripts', 'site.config.ts', 'package.json', 'package-lock.json'] : [])]);
  await git(root, ['commit', '-m', 'fixture']);
  await git(root, ['remote', 'add', 'origin', origin]);
  await git(root, ['push', '-u', 'origin', 'main']);
  return { root, origin, temp };
}

async function validDraft(root: string, body = 'First reviewed revision.\n') {
  const draft = await createDraft(root);
  return writeDraft(root, draft.id, writeMarkdown(post, body), draft.revision);
}

test('Fastify checks host, origin, CSRF and draft revisions', async (t) => {
  const root = await temporary(t);
  await mkdir(join(root, 'content/posts'), { recursive: true });
  const app = await createAdmin(root, 4322);
  t.after(() => app.close());
  const host = '127.0.0.1:4322';
  const get = await app.inject({ url: '/api/session', headers: { host } });
  const csrf = get.json().csrf as string;
  assert.equal(get.statusCode, 200);
  assert.equal((await app.inject({ url: '/api/dashboard', headers: { host: 'example.test' } })).statusCode, 403);
  assert.equal((await app.inject({ url: '/api/dashboard', headers: { host, origin: 'https://example.test' } })).statusCode, 403);
  const headers = { host, origin: `http://${host}`, 'x-archive-csrf': csrf };
  assert.equal((await app.inject({ method: 'POST', url: '/api/drafts', headers: { host }, payload: {} })).statusCode, 403);
  const created = await app.inject({ method: 'POST', url: '/api/drafts', headers, payload: {} });
  assert.equal(created.statusCode, 200);
  const draft = created.json();
  const path = `/api/drafts/${draft.id}`;
  const saved = await app.inject({ method: 'PUT', url: path, headers, payload: { raw: 'incomplete YAML', revision: draft.revision } });
  assert.equal(saved.statusCode, 200);
  const stale = await app.inject({ method: 'PUT', url: path, headers, payload: { raw: 'out of date', revision: draft.revision } });
  assert.equal(stale.statusCode, 400);
  assert.equal((await app.inject({ url: path, headers: { host } })).json().raw, 'incomplete YAML');
  assert.equal((await app.inject({ method: 'POST', url: `${path}/images`, headers: { ...headers, 'content-type': 'image/png', 'x-file-name': 'image.png' }, payload: Buffer.from('not an image') })).statusCode, 400);
});

test('Markdown preview keeps formatting and strips unsanctioned HTML and remote images', async () => {
  const raw = writeMarkdown(post, '## Header\n\n<div data-test-marker>Raw HTML</div>\n\n![External](https://example.test/pixel.png)\n\n```sh\nprintf hi\n```');
  const html = await previewMarkdown('4cf09330-839b-43e5-9d38-97317c4bbf2a', raw);
  assert.match(html, /<h2 id="preview-header">Header/);
  assert.match(html, /data-language="sh"/);
  assert.doesNotMatch(html, /data-test-marker|example\.test\/pixel/);
});

test('publishes the reviewed Markdown and image through the real build to a bare local remote', { timeout: 150_000 }, async (t) => {
  const { root } = await repository(t, true);
  const draft = await createDraft(root);
  const bytes = await readFile(join(root, 'assets/posts/building-my-own-infrastructure/build-path.png'));
  const name = await putImage(root, draft.id, bytes, 'image/png', 'A diagram.png');
  await putImage(root, draft.id, bytes, 'image/png', 'Private unused.png');
  const raw = writeMarkdown(post, `## Review\n\n![An example image](/media/${post.slug}/${name})\n`);
  const saved = await writeDraft(root, draft.id, raw, draft.revision);
  const unrelated = join(root, 'site.config.ts');
  await writeFile(unrelated, 'this deliberately invalid local edit must survive\n');
  const workflow = publishing(root);
  const head = (await git(root, ['rev-parse', 'HEAD'])).trim();
  const review = await workflow.prepare(draft.id, saved.revision);
  const paths = [`assets/posts/${post.slug}/${name}`, `content/posts/${post.slug}.md`];
  assert.deepEqual(review.paths.sort(), paths);
  assert.match(review.diff, /A reviewed publication/);
  assert.equal((await git(root, ['rev-parse', 'HEAD'])).trim(), head);
  assert.equal(await git(root, ['diff', '--cached', '--name-only']), '');
  assert.equal(await statIfExists(join(root, paths[1])), undefined);
  const result = await workflow.confirm(review.token);
  assert.equal(result.push, 'succeeded', result.message);
  assert.equal(result.deployment, 'not-confirmed');
  assert.deepEqual((await git(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', result.commit])).trim().split('\n'), paths);
  assert.match(await git(root, ['ls-remote', 'origin', 'refs/heads/main']), new RegExp(result.commit));
  assert.equal(await readFile(unrelated, 'utf8'), 'this deliberately invalid local edit must survive\n');
  assert.equal(readMarkdown(await readFile(join(root, paths[1]), 'utf8')).data.draft, false);
  assert.equal((await readDraft(root, draft.id)).publishedRevision, saved.revision);
  assert.equal(await git(root, ['ls-files', '--', '.local-drafts']), '');
});

test('blocks staged files, stale reviews, changed origin and apparent credentials', async (t) => {
  const { root, origin, temp } = await repository(t);
  const draft = await validDraft(root);
  const workflow = publishing(root, async () => {});
  await writeFile(join(root, 'unrelated.txt'), 'Do not commit me.\n');
  await git(root, ['add', '--', 'unrelated.txt']);
  await assert.rejects(workflow.prepare(draft.id, draft.revision), /staged changes/);
  assert.equal((await git(root, ['diff', '--cached', '--name-only'])).trim(), 'unrelated.txt');
  await git(root, ['restore', '--staged', '--', 'unrelated.txt']);

  const review = await workflow.prepare(draft.id, draft.revision);
  const changed = await writeDraft(root, draft.id, writeMarkdown(post, 'Changed after review.'), draft.revision);
  await assert.rejects(workflow.confirm(review.token), /draft changed after review/);
  const second = await workflow.prepare(draft.id, changed.revision);

  const clone = join(temp, 'second');
  await git(temp, ['clone', origin, clone]);
  await git(clone, ['config', 'user.name', 'Other Fixture']);
  await git(clone, ['config', 'user.email', 'other@example.test']);
  await git(clone, ['commit', '--allow-empty', '-m', 'advance remote']);
  await git(clone, ['push', 'origin', 'main']);
  await assert.rejects(workflow.confirm(second.token), /HEAD and origin differ/);
  assert.equal(await statIfExists(join(root, 'content/posts/a-reviewed-publication.md')), undefined);
  assert.equal((await readDraft(root, draft.id)).revision, changed.revision);
  const blocked = await writeDraft(root, draft.id, writeMarkdown(post, '-----BEGIN PRIVATE KEY-----\nExample fixture\n'), changed.revision);
  await assert.rejects(workflow.prepare(draft.id, blocked.revision), /Possible credential/);
});

test('keeps the local commit on push failure and retries that exact commit', async (t) => {
  const { root, origin } = await repository(t);
  const draft = await validDraft(root);
  const workflow = publishing(root, async () => {});
  const review = await workflow.prepare(draft.id, draft.revision);
  // A local receiver rejects publication until the fixture permits it.
  await git(origin, ['config', 'receive.hideRefs', 'refs/heads/main']);
  const failure = await workflow.confirm(review.token);
  assert.equal(failure.push, 'failed');
  assert.equal((await git(root, ['rev-parse', 'HEAD'])).trim(), failure.commit);
  assert.equal((await readDraft(root, draft.id)).revision, draft.revision);
  await git(origin, ['config', '--unset', 'receive.hideRefs']);
  const retry = await workflow.retry(failure.retryToken!);
  assert.equal(retry.commit, failure.commit);
  assert.equal(retry.push, 'succeeded');
});

test('a failed commit restores the reviewed paths and preserves the saved draft', async (t) => {
  const { root } = await repository(t);
  const draft = await validDraft(root);
  const workflow = publishing(root, async () => {});
  const review = await workflow.prepare(draft.id, draft.revision);
  const head = await git(root, ['rev-parse', 'HEAD']);
  await git(root, ['config', 'commit.gpgsign', 'true']);
  await git(root, ['config', 'gpg.program', '/nonexistent/signing-fixture']);
  await assert.rejects(workflow.confirm(review.token), /could not create the commit/);
  assert.equal(await statIfExists(join(root, 'content/posts/a-reviewed-publication.md')), undefined);
  assert.equal(await git(root, ['diff', '--cached', '--name-only']), '');
  assert.equal(await git(root, ['rev-parse', 'HEAD']), head);
  assert.equal((await readDraft(root, draft.id)).raw, draft.raw);
});
