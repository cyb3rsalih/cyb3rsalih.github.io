import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import rehypeShiki from '@shikijs/rehype';
import { imageReference, splitMarkdown } from '../../../../shared/content.ts';
import { articleMarkup, highlightTheme, labelCode } from '../../../../shared/markup.ts';

export async function previewMarkdown(id: string, raw: string) {
  const { body } = splitMarkdown(raw);
  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { clobberPrefix: '' })
    .use(rehypeSanitize, { ...defaultSchema, clobberPrefix: 'preview-' })
    .use(rehypeSlug, { prefix: 'preview-' })
    .use(rehypeShiki, { theme: highlightTheme, transformers: [labelCode], defaultLanguage: 'text', fallbackLanguage: 'text' })
    .use(articleMarkup, {
      async image(src: string) {
        const ref = imageReference(src);
        return ref ? { url: `/api/drafts/${id}/images/${ref.slug}/${ref.name}` } : undefined;
      },
      link(href: string) {
        if (href.startsWith('#')) return `#preview-${href.slice(1)}`;
        if (/^(https?:|mailto:)/i.test(href)) return href;
        return '#';
      },
    })
    .use(rehypeStringify)
    .process(body);
  return String(result);
}
