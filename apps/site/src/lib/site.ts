import { getCollection, type CollectionEntry } from 'astro:content';
import { siteConfig } from '../../../../site.config.ts';
import { slugify } from '../../../../shared/content.ts';

export type Post = CollectionEntry<'posts'>;
export type Taxonomy = 'category' | 'tag';

export function link(path = '') {
  const base = import.meta.env.BASE_URL;
  return `${base.endsWith('/') ? base : `${base}/`}${path.replace(/^\/+/, '')}`;
}

export function postLink(post: Post) {
  return link(`posts/${post.data.slug}/`);
}

export async function publicPosts() {
  return (await getCollection('posts', ({ data }) => !data.draft))
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || a.data.slug.localeCompare(b.data.slug));
}

export function taxonomyItems(posts: Post[], type: Taxonomy) {
  const groups = new Map<string, { slug: string; label: string; posts: Post[] }>();
  for (const post of posts) {
    const labels = type === 'category' ? [post.data.category] : post.data.tags;
    for (const label of labels) {
      const slug = slugify(label);
      if (!groups.has(slug)) groups.set(slug, { slug, label, posts: [] });
      groups.get(slug)!.posts.push(post);
    }
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, siteConfig.language));
}

export const taxPath = (type: Taxonomy, slug = '') => type === 'category' ? `categories/${slug ? `${slug}/` : ''}` : `tags/${slug ? `${slug}/` : ''}`;

export function windows(posts: Post[], firstPath = '', order: 'newest' | 'oldest' = 'newest') {
  const sorted = order === 'oldest' ? posts.toReversed() : posts;
  const count = Math.max(1, Math.ceil(sorted.length / siteConfig.pageSize));
  return Array.from({ length: count }, (_, offset) => {
    const start = offset * siteConfig.pageSize;
    const pagePath = (index: number) => index ? `${firstPath}page/${index + 1}/` : firstPath;
    return {
      path: pagePath(offset), entries: sorted.slice(start, start + siteConfig.pageSize),
      start, total: sorted.length, current: offset + 1, count, order,
      prev: offset > 0 ? link(pagePath(offset - 1)) : undefined,
      next: offset + 1 < count ? link(pagePath(offset + 1)) : undefined,
    };
  });
}
export type ListingPage = ReturnType<typeof windows>[number];
