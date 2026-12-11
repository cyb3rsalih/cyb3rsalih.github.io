import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { siteConfig } from '../../../../site.config.ts';
import { postLink, publicPosts } from '../lib/site.ts';

export const GET: APIRoute = async ({ site }) => rss({
  title: siteConfig.name,
  description: siteConfig.description,
  site: site!,
  items: (await publicPosts()).map((post) => ({
    title: post.data.title, description: post.data.description,
    link: postLink(post), pubDate: new Date(post.data.date),
    categories: [post.data.category, ...post.data.tags],
  })),
});
