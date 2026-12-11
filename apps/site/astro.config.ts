import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import { deployment } from '../../site.config.ts';
import { imageReference } from '../../shared/content.ts';
import { inspectImageFile } from '../../shared/articles.ts';
import { safePath, statIfExists } from '../../shared/files.ts';
import { articleMarkup, highlightTheme, labelCode } from '../../shared/markup.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { origin, base } = deployment();
const prefix = (url: string) => `${base}${url.slice(1)}`;

export default defineConfig({
  site: origin,
  base,
  trailingSlash: 'ignore',
  vite: { define: { __ARCHIVE_ROOT__: JSON.stringify(root) } },
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [
    sitemap({ filter: (url) => !new URL(url).pathname.slice(base.length).startsWith('search') }),
    {
      name: 'archive-custom-domain',
      hooks: { 'astro:build:done': async ({ dir }) => {
        const { customDomain } = deployment();
        if (customDomain) await writeFile(new URL('CNAME', dir), `${customDomain}\n`);
      } },
    },
  ],
  markdown: {
    syntaxHighlight: { type: 'shiki', excludeLangs: [] },
    shikiConfig: { theme: highlightTheme, transformers: [labelCode] },
    processor: unified({
      smartypants: false,
      remarkRehype: { allowDangerousHtml: false },
      rehypePlugins: [[articleMarkup, {
        async image(src: string) {
          const ref = imageReference(src);
          if (!ref) return undefined;
          const path = await safePath(root, `assets/posts/${ref.slug}/${ref.name}`);
          // Collection loaders also parse legacy draft entries, whose images may be private.
          if (!(await statIfExists(path))) return undefined;
          return { url: prefix(src), ...inspectImageFile(await readFile(path), ref.name) };
        },
        link: (href: string) => href.startsWith('/') && !href.startsWith('//') ? prefix(href) : href,
      }]],
    }),
  },
});
