import { parseDocument, stringify } from 'yaml';
import { z } from 'zod';

export function slugify(value: string) {
  return value.trim().toLocaleLowerCase('tr')
    .replace(/[ı]/g, 'i').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96).replace(/-$/, '');
}

export const slugSchema = z.string().max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase slug with hyphens between words.');
export const imageNameSchema = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:png|jpe?g|webp|gif|avif)$/);
export const imageLimit = 8 * 1024 * 1024;
export const articleLimit = 512 * 1024;
export const imageMime: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
};

const isoDate = z.preprocess((value) => {
  // Astro's YAML loader reads bare ISO dates as UTC Date objects.
  if (value instanceof Date && Number.isFinite(value.getTime()) && value.toISOString().endsWith('T00:00:00.000Z')) {
    return value.toISOString().slice(0, 10);
  }
  return value;
}, z.iso.date());

const label = z.string().trim().min(1).max(40).refine((value) => Boolean(slugify(value)), 'Use a label that can form a URL.');
export const postSchema = z.strictObject({
  title: z.string().trim().min(1).max(160),
  slug: slugSchema,
  description: z.string().trim().min(1).max(300),
  date: isoDate,
  updatedAt: isoDate.optional(),
  category: label,
  tags: z.array(label).max(16).refine((tags) => new Set(tags.map(slugify)).size === tags.length, 'Tags must be unique.').default([]),
  draft: z.boolean().default(false),
  featured: z.boolean().default(false),
  language: z.enum(['tr', 'en']).default('en'),
}).refine(({ date, updatedAt }) => !updatedAt || updatedAt >= date, {
  path: ['updatedAt'], message: 'Last updated cannot be earlier than publication.',
});

export type PostData = z.infer<typeof postSchema>;

export function splitMarkdown(raw: string) {
  const text = raw.replace(/^\uFEFF/, '');
  const opening = /^---[ \t]*\r?\n/.exec(text);
  if (!opening) throw new Error('Expected YAML frontmatter beginning with ---.');
  const afterOpening = text.slice(opening[0].length);
  const closing = /^---[ \t]*(?:\r?\n|$)/m.exec(afterOpening);
  if (!closing) throw new Error('Expected a closing --- after YAML frontmatter.');
  const yaml = afterOpening.slice(0, closing.index);
  const document = parseDocument(yaml, { strict: true, uniqueKeys: true });
  const problem = document.errors[0] ?? document.warnings[0];
  if (problem) throw new Error(`Invalid YAML: ${problem.message}`);
  return { data: document.toJS({ maxAliasCount: 0 }) as unknown, body: afterOpening.slice(closing.index + closing[0].length) };
}

export function readMarkdown(raw: string) {
  const { data, body } = splitMarkdown(raw);
  const parsed = postSchema.safeParse(data);
  if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'frontmatter'}: ${issue.message}`).join('\n'));
  return { data: parsed.data, body };
}

export function writeMarkdown(data: Record<string, unknown>, body: string) {
  return `---\n${stringify(data, { lineWidth: 0 })}---\n${body.startsWith('\n') ? '' : '\n'}${body}`;
}

export function imageReference(url: string) {
  const match = /^\/media\/([^/]+)\/([^/]+)$/.exec(url);
  if (!match || !slugSchema.safeParse(match[1]).success || !imageNameSchema.safeParse(match[2]).success) return undefined;
  return { slug: match[1], name: match[2] };
}

export function wordStats(text: string, language = 'en') {
  const words = [...new Intl.Segmenter(language, { granularity: 'word' }).segment(text)].filter((part) => part.isWordLike).length;
  return { words, minutes: Math.max(1, Math.ceil(words / 220)) };
}

export function formatDate(date: string) {
  return date.replaceAll('-', '.');
}
