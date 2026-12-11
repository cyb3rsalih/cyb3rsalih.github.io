import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { fileURLToPath } from 'node:url';
import { postSchema } from '../../../shared/content.ts';

const posts = defineCollection({
  loader: glob({ pattern: '*.md', base: fileURLToPath(new URL('../../../content/posts', import.meta.url)) }),
  schema: postSchema,
});

export const collections = { posts };
