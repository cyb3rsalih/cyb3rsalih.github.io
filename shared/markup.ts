import type { Root, Element } from 'hast';
import { visit, SKIP } from 'unist-util-visit';

export const highlightTheme = 'github-dark';

export const labelCode = {
  pre(this: { options: { lang: string } }, node: Element) {
    node.properties.dataLanguage = this.options.lang;
  },
};

function element(tagName: string, properties: Element['properties'], children: Element['children'] = []): Element {
  return { type: 'element', tagName, properties, children };
}

export function articleMarkup(options: { image: (src: string) => Promise<{ url: string; width?: number; height?: number } | undefined>; link?: (href: string) => string }) {
  return async (tree: Root) => {
    const pending: Promise<void>[] = [];
    visit(tree, 'element', (node) => {
      if (node.tagName === 'img' && typeof node.properties.src === 'string') {
        const src = node.properties.src;
        pending.push(options.image(src).then((image) => {
          if (image) Object.assign(node.properties, { src: image.url, width: image.width, height: image.height, loading: 'lazy', decoding: 'async' });
          else delete node.properties.src;
        }));
      }
      if (node.tagName === 'a' && typeof node.properties.href === 'string' && options.link) {
        node.properties.href = options.link(node.properties.href);
      }
    });
    visit(tree, 'element', (node, index, parent) => {
      if (index === undefined || !parent) return;
      if (node.tagName === 'table') {
        parent.children[index] = element('div', { className: ['table-scroll'], tabIndex: 0, role: 'region', ariaLabel: 'Data table' }, [node]);
        return SKIP;
      }
      if (node.tagName === 'pre') {
        const language = String(node.properties.dataLanguage || 'text');
        const tools = element('div', { className: ['code-tools'] }, [
          element('span', {}, [{ type: 'text', value: language }]),
          element('button', { type: 'button', dataCopy: true, hidden: true }, [{ type: 'text', value: 'Copy' }]),
        ]);
        parent.children[index] = element('div', { className: ['code-frame'] }, [tools, node]);
        return SKIP;
      }
    });
    await Promise.all(pending);
  };
}
