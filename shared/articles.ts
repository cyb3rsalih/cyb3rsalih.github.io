import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { imageSize } from 'image-size';
import type { Image } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { articleLimit, imageLimit, imageNameSchema, imageReference, readMarkdown } from './content.ts';
import { safePath, statIfExists } from './files.ts';

export const markdownParser = unified().use(remarkParse).use(remarkGfm);

export function inspectBody(body: string, slug: string) {
  const tree = markdownParser.parse(body);
  const images = new Set<string>();
  const definitions = new Map(tree.children.filter((node) => node.type === 'definition').map((node) => [node.identifier, node.url]));
  function inspectImage(url: string, alt: string | null | undefined) {
    const ref = imageReference(url);
    if (!ref || ref.slug !== slug) throw new Error(`Image must use /media/${slug}/<filename>: ${url}`);
    if (!alt?.trim()) throw new Error(`Image must have alt text: ${url}`);
    images.add(ref.name);
  }
  visit(tree, 'html', () => { throw new Error('Raw HTML is disabled. Use Markdown syntax.'); });
  visit(tree, 'image', (node: Image) => inspectImage(node.url, node.alt));
  visit(tree, 'imageReference', (node) => inspectImage(definitions.get(node.identifier) ?? '', node.alt));
  visit(tree, ['link', 'definition'], (node) => {
    if ('url' in node && (/^[\\/]{2}|[\u0000-\u001F\\]/.test(node.url) ||
      (/^[a-z][\w+.-]*:/i.test(node.url) && !/^(https?|mailto):/i.test(node.url)))) {
      throw new Error(`Unsupported link URL: ${node.url}`);
    }
  });
  return images;
}

export function inspectImageFile(bytes: Uint8Array, name: string) {
  imageNameSchema.parse(name);
  if (bytes.length > imageLimit) throw new Error(`${name} exceeds the 8 MiB image limit.`);
  const { width, height, type } = imageSize(bytes);
  const extension = extname(name).slice(1).replace('jpeg', 'jpg');
  if (width < 1 || height < 1 || width * height > 32_000_000 || type !== extension) {
    throw new Error(`Unsupported image data or dimensions: ${name}`);
  }
  return { width, height };
}

export async function readPublicPosts(root: string) {
  const folder = await safePath(root, 'content/posts', { directory: true });
  if (!(await statIfExists(folder))) return [];
  const entries = await readdir(folder, { withFileTypes: true });
  const slugs = new Map<string, string>();
  const posts = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.name.endsWith('.md')) continue;
    try {
      const path = await safePath(root, `content/posts/${entry.name}`);
      if ((await statIfExists(path))!.size > articleLimit) throw new Error('Article exceeds 512 KiB.');
      const raw = await readFile(path, 'utf8');
      const { data, body } = readMarkdown(raw);
      const duplicate = slugs.get(data.slug);
      if (duplicate) throw new Error(`Duplicate slug "${data.slug}" (also in ${duplicate}).`);
      slugs.set(data.slug, entry.name);
      posts.push({ data, body, raw, filename: entry.name, modified: (await statIfExists(path))!.mtime.toISOString() });
    } catch (error) {
      throw new Error(`content/posts/${entry.name}: ${(error as Error).message}`);
    }
  }
  for (const post of posts) {
    if (post.filename !== `${post.data.slug}.md`) throw new Error(`content/posts/${post.filename}: Expected filename ${post.data.slug}.md.`);
  }
  return posts;
}

export async function validateContent(root: string) {
  const posts = await readPublicPosts(root);
  for (const { data, body, filename } of posts) {
    try {
      if (data.draft) continue;
      for (const name of inspectBody(body, data.slug)) {
        const path = await safePath(root, `assets/posts/${data.slug}/${name}`);
        const info = await statIfExists(path);
        if (!info || info.size > imageLimit) throw new Error(`Missing or oversized image: ${name}`);
        inspectImageFile(await readFile(path), name);
      }
    } catch (error) {
      throw new Error(`content/posts/${filename}: ${(error as Error).message}`);
    }
  }
  return posts;
}
