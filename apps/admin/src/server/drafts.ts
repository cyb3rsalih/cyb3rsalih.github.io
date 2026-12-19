import { createHash, randomUUID } from 'node:crypto';
import { readFile, readdir, rename, rm } from 'node:fs/promises';
import sharp from 'sharp';
import { z } from 'zod';
import {
  articleLimit, imageLimit, imageNameSchema, readMarkdown, slugSchema, slugify, writeMarkdown,
} from '../../../../shared/content.ts';
import { inspectImageFile } from '../../../../shared/articles.ts';
import { atomicWrite, safePath, statIfExists } from '../../../../shared/files.ts';

export const draftIdSchema = z.uuid();
const draftMetaSchema = z.strictObject({
  sourceSlug: slugSchema.optional(), sourceHash: z.string().optional(), publishedRevision: z.string().optional(),
});
export const revision = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
export const today = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export async function readDraft(root: string, id: string) {
  draftIdSchema.parse(id);
  const path = await safePath(root, `.local-drafts/${id}/article.md`);
  const info = await statIfExists(path);
  if (!info || info.size > articleLimit) throw new Error('Draft is missing or exceeds 512 KiB.');
  const raw = await readFile(path, 'utf8');
  const metaPath = await safePath(root, `.local-drafts/${id}/meta.json`);
  const meta = draftMetaSchema.parse(JSON.parse(await readFile(metaPath, 'utf8')));
  return { id, raw, revision: revision(raw), modified: info.mtime.toISOString(), ...meta };
}

export async function listDrafts(root: string) {
  const directory = await safePath(root, '.local-drafts', { directory: true, createParents: true });
  const entries = await readdir(directory, { withFileTypes: true });
  const drafts = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !draftIdSchema.safeParse(entry.name).success) continue;
    const draft = await readDraft(root, entry.name);
    if (draft.publishedRevision === draft.revision) continue;
    let title: string | undefined;
    try { title = readMarkdown(draft.raw).data.title; } catch { /* Incomplete frontmatter is allowed in drafts. */ }
    drafts.push({ id: draft.id, title: title ?? 'Untitled draft', modified: draft.modified, revision: draft.revision, sourceSlug: draft.sourceSlug });
  }
  return drafts.sort((a, b) => b.modified.localeCompare(a.modified));
}

export async function createDraft(root: string, sourceSlug?: string) {
  let raw = writeMarkdown({ title: '', slug: '', description: '', date: today(), category: '', tags: [], draft: true, featured: false, language: 'en' }, '');
  let sourceHash: string | undefined;
  if (sourceSlug) {
    slugSchema.parse(sourceSlug);
    const existing = (await listDrafts(root)).find((draft) => draft.sourceSlug === sourceSlug);
    if (existing) return readDraft(root, existing.id);
    const path = await safePath(root, `content/posts/${sourceSlug}.md`);
    raw = await readFile(path, 'utf8');
    sourceHash = revision(raw);
    if (readMarkdown(raw).data.draft) throw new Error('Move this legacy draft into ignored local storage manually.');
  }
  const id = randomUUID();
  const temporary = `.local-drafts/.new-${id}`;
  const directory = await safePath(root, temporary, { directory: true, createParents: true });
  try {
    await atomicWrite(await safePath(root, `${temporary}/meta.json`), JSON.stringify({ sourceSlug, sourceHash }));
    await atomicWrite(await safePath(root, `${temporary}/article.md`), raw);
    await rename(directory, await safePath(root, `.local-drafts/${id}`, { directory: true }));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  return readDraft(root, id);
}

export async function writeDraft(root: string, id: string, raw: string, expectedRevision: string) {
  if (Buffer.byteLength(raw) > articleLimit) throw new Error('Draft exceeds 512 KiB.');
  const draft = await readDraft(root, id);
  if (draft.revision !== expectedRevision) throw new Error('This draft changed in another tab. Reopen it before saving.');
  await atomicWrite(await safePath(root, `.local-drafts/${id}/article.md`), raw);
  return readDraft(root, id);
}

export async function markPublished(root: string, id: string, publishedRevision: string, sourceSlug: string, sourceHash: string) {
  await readDraft(root, id);
  await atomicWrite(await safePath(root, `.local-drafts/${id}/meta.json`), JSON.stringify({ sourceSlug, sourceHash, publishedRevision }));
}

export async function trashDraft(root: string, id: string, expectedRevision: string) {
  const draft = await readDraft(root, id);
  if (draft.revision !== expectedRevision) throw new Error('This draft changed. Refresh the list and try again.');
  const source = await safePath(root, `.local-drafts/${id}`, { directory: true });
  const destination = await safePath(root, `.local-drafts/.trash/draft-${id}-${randomUUID()}`, { directory: true, createParents: true });
  await rename(source, destination);
}

export async function putImage(root: string, id: string, bytes: Buffer, mime: string, filename: string) {
  await readDraft(root, id);
  if (bytes.length > imageLimit) throw new Error('Image exceeds 8 MiB.');
  const formats: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/webp': 'webp' };
  if (!formats[mime]) throw new Error('Choose a PNG, JPEG or WebP image.');
  const image = sharp(bytes, { limitInputPixels: 32_000_000, failOn: 'warning' });
  const meta = await image.metadata().catch(() => { throw new Error('Invalid image file.'); });
  if (meta.format !== formats[mime] || !meta.width || !meta.height || (meta.pages ?? 1) > 1) {
    throw new Error('Only still PNG, JPEG and WebP files with matching image data are accepted.');
  }
  const optimized = await image.autoOrient().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  const stem = slugify(filename.replace(/\.[a-z0-9]+$/i, '')).slice(0, 72).replace(/-$/, '') || 'image';
  const name = `${stem}-${revision(optimized).slice(0, 12)}.webp`;
  inspectImageFile(optimized, name);
  const path = await safePath(root, `.local-drafts/${id}/assets/${name}`, { createParents: true });
  if (!(await statIfExists(path))) await atomicWrite(path, optimized);
  return name;
}

export async function draftImage(root: string, id: string, slug: string, name: string) {
  const draft = await readDraft(root, id);
  slugSchema.parse(slug);
  imageNameSchema.parse(name);
  const path = await safePath(root, `.local-drafts/${id}/assets/${name}`);
  if (await statIfExists(path)) return path;
  if (draft.sourceSlug === slug) return safePath(root, `assets/posts/${slug}/${name}`);
  return undefined;
}
