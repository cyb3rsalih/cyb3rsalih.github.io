import type { APIRoute, GetStaticPaths } from 'astro';
import { readFile } from 'node:fs/promises';
import { inspectBody } from '../../../../../../shared/articles.ts';
import { imageMime } from '../../../../../../shared/content.ts';
import { safePath } from '../../../../../../shared/files.ts';
import { publicPosts } from '../../../lib/site.ts';

declare const __ARCHIVE_ROOT__: string;

export const getStaticPaths: GetStaticPaths = async () => {
  return (await publicPosts()).flatMap(({ data, body }) => [...inspectBody(body ?? '', data.slug)]
    .map((file) => ({ params: { slug: data.slug, file } })));
};

export const GET: APIRoute = async ({ params: { slug, file } }) => {
  const path = await safePath(__ARCHIVE_ROOT__, `assets/posts/${slug}/${file}`);
  const contents = await readFile(path);
  return new Response(new Uint8Array(contents), { headers: { 'content-type': imageMime[file!.split('.').at(-1)!] } });
};
