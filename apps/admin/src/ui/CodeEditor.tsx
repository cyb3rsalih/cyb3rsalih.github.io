import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { indentWithTab } from '@codemirror/commands';

const theme = EditorView.theme({
  '&': { height: '100%', minHeight: '24rem', backgroundColor: '#080b08', color: '#b2c3ad', fontSize: '0.92rem' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.65', overflow: 'auto' },
  '.cm-content': { paddingBlock: '0.65rem', caretColor: '#a3ff72' },
  '.cm-gutters': { backgroundColor: '#0d140d', color: '#829a7a', borderRight: '1px solid #263c23' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: '#132010' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#284221' },
  '.cm-cursor': { borderLeftColor: '#a3ff72' },
  '.cm-panel': { backgroundColor: '#0d140d', color: '#b2c3ad' },
  '.cm-tooltip': { backgroundColor: '#0d140d', borderColor: '#385334', color: '#b2c3ad' },
}, { dark: true });

const markdownHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.heading, color: 'var(--bright)', fontWeight: '600' },
  { tag: [tags.link, tags.url], color: 'var(--green)', textDecoration: 'underline' },
  { tag: [tags.monospace, tags.meta, tags.processingInstruction], color: 'var(--warning)' },
  { tag: tags.quote, color: 'var(--muted)', fontStyle: 'italic' },
  { tag: tags.strong, color: 'var(--bright)', fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
]));

export type EditorHandle = { insert: (before: string, after?: string, sample?: string) => void; select: () => void };

interface Props { value: string; placeholder: string; onChange: (value: string) => void; onImage: (file: File) => void; onSave: () => void }

export const CodeEditor = forwardRef<EditorHandle, Props>(function CodeEditor(props, ref) {
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  const synchronizing = useRef(false);
  const imageCursor = useRef<number | null>(null);

  useEffect(() => {
    function image(view: EditorView, file: File | undefined, position = view.state.selection.main.from) {
      if (!file) return false;
      imageCursor.current = position;
      callbacks.current.onImage(file);
      return true;
    }
    const editor = new EditorView({
      parent: container.current!,
      state: EditorState.create({
        doc: callbacks.current.value,
        extensions: [
          basicSetup, markdown(), theme, markdownHighlight, EditorView.lineWrapping, placeholder(callbacks.current.placeholder),
          EditorView.contentAttributes.of({ 'aria-label': 'Markdown editor' }),
          keymap.of([{ key: 'Mod-s', run: () => { callbacks.current.onSave(); return true; } }, indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !synchronizing.current) callbacks.current.onChange(update.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            paste(event, view) {
              return image(view, [...(event.clipboardData?.files ?? [])].find((file) => file.type.startsWith('image/')));
            },
            dragover(event) {
              if (!event.dataTransfer?.types.includes('Files')) return false;
              event.preventDefault();
              return true;
            },
            drop(event, view) {
              const file = event.dataTransfer?.files[0];
              if (!file) return false;
              event.preventDefault();
              return image(view, file, view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined);
            },
          }),
        ],
      }),
    });
    view.current = editor;
    return () => editor.destroy();
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === props.value) return;
    synchronizing.current = true;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: props.value } });
    synchronizing.current = false;
  }, [props.value]);

  useImperativeHandle(ref, () => ({
    select() {
      if (view.current) imageCursor.current = view.current.state.selection.main.from;
    },
    insert(before, after = '', sample = '') {
      const editor = view.current;
      if (!editor) return;
      const { from, to } = editor.state.selection.main;
      const isImage = before.startsWith('![');
      const position = isImage && imageCursor.current !== null ? Math.min(imageCursor.current, editor.state.doc.length) : from;
      const end = isImage ? position : to;
      const selection = isImage ? '' : editor.state.sliceDoc(position, end) || sample;
      const insert = `${before}${selection}${after}`;
      editor.dispatch({ changes: { from: position, to: end, insert }, selection: { anchor: position + before.length + selection.length }, scrollIntoView: true });
      if (isImage) imageCursor.current = null;
      editor.focus();
    },
  }), []);

  return <div className="cm-host" ref={container} />;
});
