import type { APIRoute } from 'astro';
import { link } from '../lib/site.ts';
export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\nSitemap: ${new URL(link('sitemap.xml'), site)}\n`, {
  headers: { 'content-type': 'text/plain; charset=utf-8' },
});
