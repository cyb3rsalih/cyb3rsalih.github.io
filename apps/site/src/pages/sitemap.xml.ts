import type { APIRoute } from 'astro';
import { link } from '../lib/site.ts';
export const GET: APIRoute = ({ site }) => new Response(
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${new URL(link('sitemap-0.xml'), site)}</loc></sitemap></sitemapindex>\n`,
  { headers: { 'content-type': 'application/xml; charset=utf-8' } },
);
