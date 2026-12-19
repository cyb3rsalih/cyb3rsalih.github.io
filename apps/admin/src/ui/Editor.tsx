import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { postSchema, splitMarkdown, slugify, slugSchema, wordStats, writeMarkdown } from '../../../../shared/content.ts';
import { api, errorMessage } from './api.ts';
import type { Delivery, Draft, Review } from './api.ts';
import { CodeEditor } from './CodeEditor.tsx';
import { ReviewDialog } from './ReviewDialog.tsx';
import type { EditorHandle } from './CodeEditor.tsx';

type Mode = 'split' | 'edit' | 'preview';
interface Props { draft: Draft; categories: string[]; pendingSync: boolean; onExit: (delivery?: Delivery) => void }

function fields(raw: string) {
  try {
    const parsed = splitMarkdown(raw);
    const metadata = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
      ? parsed.data as Record<string, unknown> : {};
    return { body: parsed.body, metadata };
  } catch {
    return undefined;
  }
}

function summaryText(body: string, title: string) {
  const line = body.split('\n').map((value) => value.trim()).find((value) => /^[\p{L}\p{N}]/u.test(value));
  if (!line) return title;
  const plain = line.replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '');
  return plain.length > 280 ? plain.slice(0, 277).replace(/\s+\S*$/, '') + '…' : plain;
}

export default function Editor({ draft, categories, pendingSync, onExit }: Props) {
  const [raw, setRaw] = useState(draft.raw);
  const rawRef = useRef(draft.raw);
  const saved = useRef({ raw: draft.raw, revision: draft.revision });
  const saving = useRef<Promise<{ raw: string; revision: string }> | null>(null);
  const [saveState, setSaveState] = useState('Saved locally');
  const [error, setError] = useState('');
  const [rawMode, setRawMode] = useState(false);
  const [showFields, setShowFields] = useState(false);
  const [mode, setMode] = useState<Mode>('edit');
  const [fullscreen, setFullscreen] = useState(false);
  const [rendered, setRendered] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [review, setReview] = useState<Review>();
  const [running, setRunning] = useState('');
  const [image, setImage] = useState<File>();
  const [alt, setAlt] = useState('');
  const [tagInput, setTagInput] = useState('');
  const editor = useRef<EditorHandle>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const altInput = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => fields(raw), [raw]);
  const metadata = parsed?.metadata ?? {};
  const value = (name: string) => typeof metadata[name] === 'string' ? metadata[name] as string : '';
  const tags = Array.isArray(metadata.tags) ? metadata.tags.filter((tag): tag is string => typeof tag === 'string') : [];
  const language = value('language') === 'tr' ? 'tr' : 'en';
  const stats = useMemo(() => wordStats(parsed?.body ?? raw, language), [parsed?.body, raw, language]);

  function updateRaw(text: string) {
    rawRef.current = text;
    setRaw(text);
  }

  function setField(name: string, input: unknown) {
    const current = fields(rawRef.current);
    if (!current) return;
    const data = { ...current.metadata, [name]: input };
    if (input === '' && name === 'updatedAt') delete data.updatedAt;
    if (name === 'title' && typeof input === 'string' && !draft.sourceSlug &&
      (!data.slug || (typeof current.metadata.title === 'string' && data.slug === slugify(current.metadata.title)))) {
      data.slug = slugify(input) || data.slug;
    }
    let body = current.body;
    if (data.slug !== current.metadata.slug && slugSchema.safeParse(current.metadata.slug).success && slugSchema.safeParse(data.slug).success) {
      body = body.replaceAll(`/media/${current.metadata.slug}/`, `/media/${data.slug}/`);
    }
    updateRaw(writeMarkdown(data, body));
  }

  const save = useCallback(() => {
    if (saving.current) return saving.current;
    const persist = async () => {
      while (rawRef.current !== saved.current.raw) {
        const snapshot = rawRef.current;
        setSaveState('Saving…');
        const result = await api<Draft>(`drafts/${draft.id}`, 'PUT', { raw: snapshot, revision: saved.current.revision });
        saved.current = { raw: result.raw, revision: result.revision };
      }
      setSaveState('Saved locally');
      return saved.current;
    };
    saving.current = persist().catch((failure) => {
      setSaveState('Save failed');
      setError(errorMessage(failure));
      throw failure;
    }).finally(() => { saving.current = null; });
    return saving.current;
  }, [draft.id]);

  const saveNow = useCallback(() => { setError(''); void save().catch(() => {}); }, [save]);

  useEffect(() => {
    if (raw === saved.current.raw) return;
    const timer = setTimeout(() => { void save().catch(() => {}); }, 650);
    return () => clearTimeout(timer);
  }, [raw, save]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        if (!event.defaultPrevented) { event.preventDefault(); saveNow(); }
      }
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setFullscreen(false);
    };
    const onClose = (event: BeforeUnloadEvent) => {
      if (rawRef.current !== saved.current.raw) { event.preventDefault(); event.returnValue = true; }
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onClose);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onClose);
    };
  }, [saveNow]);

  useEffect(() => {
    if (mode === 'edit') return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void api<{ html: string }>(`drafts/${draft.id}/preview`, 'POST', { raw }, controller.signal)
        .then(({ html }) => { if (!controller.signal.aborted) { setRendered(html); setPreviewError(''); } })
        .catch((failure) => { if (!controller.signal.aborted) setPreviewError(errorMessage(failure)); });
    }, 260);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [draft.id, mode, raw]);

  useEffect(() => { if (image) altInput.current?.focus(); }, [image]);
  useEffect(() => {
    if (!draft.sourceSlug && !fields(draft.raw)?.metadata.title) titleInput.current?.focus();
  }, [draft.raw, draft.sourceSlug]);

  function chooseImage(file: File) {
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Choose a PNG, JPEG or WebP image.');
      return;
    }
    setImage(file);
    setAlt('');
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!image || !alt.trim()) return;
    const slug = value('slug');
    if (!slugSchema.safeParse(slug).success) { setError('Set a valid slug before inserting an image.'); return; }
    setRunning('upload');
    setError('');
    try {
      const { name } = await api<{ name: string }>(`drafts/${draft.id}/images`, 'POST', image);
      const text = alt.trim().replace(/[\\[\]]/g, '\\$&');
      editor.current?.insert(`![${text}](/media/${slug}/${name})`);
      setImage(undefined);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  async function prepare() {
    setRunning('prepare');
    setError('');
    try {
      const current = fields(rawRef.current);
      if (!current) throw new Error('Fix the post settings in Raw Markdown before publishing.');
      const metadata = { ...current.metadata };
      const title = typeof metadata.title === 'string' ? metadata.title.trim() : '';
      if (!title) {
        titleInput.current?.focus();
        throw new Error('Add a title to publish this article.');
      }
      if (!metadata.slug && !draft.sourceSlug) metadata.slug = slugify(title);
      if (!metadata.description) metadata.description = summaryText(current.body, title);
      if (!metadata.category) metadata.category = 'General';
      const validated = postSchema.safeParse(metadata);
      if (!validated.success) {
        setShowFields(true);
        throw new Error(validated.error.issues.map(({ path, message }) => `${path.join('.') || 'Post settings'}: ${message}`).join('\n'));
      }
      if (Object.keys(metadata).some((name) => metadata[name] !== current.metadata[name])) {
        updateRaw(writeMarkdown(metadata, current.body));
      }
      const snapshot = await save();
      const result = await api<Review>('publish/prepare', 'POST', { id: draft.id, revision: snapshot.revision });
      if (rawRef.current !== snapshot.raw) throw new Error('The draft changed during the check. Choose Publish again.');
      setReview(result);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  async function publish(token: string) {
    setRunning('push');
    setError('');
    try {
      const result = await api<Delivery>('publish/confirm', 'POST', { token });
      setReview(undefined);
      onExit(result);
    } catch (failure) {
      setReview(undefined);
      setError(errorMessage(failure));
    } finally { setRunning(''); }
  }

  function addTags(event: FormEvent) {
    event.preventDefault();
    const all = [...tags, ...tagInput.split(',').map((tag) => tag.trim()).filter(Boolean)];
    const distinct = [...new Map(all.map((tag) => [slugify(tag), tag])).values()];
    setField('tags', distinct);
    setTagInput('');
  }

  const tools = [
    ['H2', '\n## ', '', 'Heading'],
    ['Bold', '**', '**', 'text'],
    ['Italic', '*', '*', 'text'],
    ['Link', '[', '](https://example.com)', 'link text'],
    ['Quote', '\n> ', '', 'Quote'],
    ['Task', '\n- [ ] ', '', 'Task'],
    ['Code', '\n```text\n', '\n```\n', 'code'],
    ['Table', '\n| Name | Value |\n| --- | --- |\n| ', ' | Value |\n', 'Name'],
  ];
  const effectiveRaw = rawMode || !parsed;

  return <section className={`editor-screen${fullscreen ? ' fullscreen' : ''}`} aria-label="Article editor">
    <div className="editor-top">
      <button type="button" className="back" onClick={() => { void save().then(() => onExit()).catch(() => {}); }} disabled={!!running}>← Writing desk</button>
      <div className="actions">
        <span className="save-state" role="status">{running === 'prepare' ? 'Checking article…' : raw !== saved.current.raw && saveState === 'Saved locally' ? 'Unsaved changes' : saveState}</span>
        <button type="button" onClick={saveNow} disabled={!!running}>Save draft</button>
        <button type="button" className="primary" onClick={() => { void prepare(); }} disabled={!!running || pendingSync}>{draft.sourceSlug ? 'Publish update' : 'Publish'}</button>
      </div>
    </div>
    {parsed ? <label className="compose-title"><span className="sr-only">Article title</span>
      <input ref={titleInput} value={value('title')} maxLength={160} placeholder="Article title"
        onChange={(event) => setField('title', event.target.value)} />
    </label> : <h1>Raw Markdown</h1>}
    {error && <pre className="error" role="alert">{error}</pre>}
    {pendingSync && <p className="notice">An earlier change is waiting to sync. You can keep editing and retry it from the writing desk.</p>}
    <details className="metadata" open={!fullscreen && showFields} onToggle={(event) => { if (!fullscreen) setShowFields(event.currentTarget.open); }}>
      <summary>Post settings</summary>
      {!parsed ? <p className="error">Fix the YAML in Raw Markdown mode to edit these fields.</p> : <div className="metadata-grid">
        <label>Category<input list="categories" value={value('category')} placeholder="General" maxLength={40} onChange={(event) => setField('category', event.target.value)} />
          <datalist id="categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></label>
        <div className="field-with-action"><label htmlFor="post-slug">Slug</label><span className="input-action"><input id="post-slug" value={value('slug')} maxLength={96} readOnly={!!draft.sourceSlug}
          onChange={(event) => setField('slug', event.target.value)} />
          {!draft.sourceSlug && <button type="button" onClick={() => setField('slug', slugify(value('title')))}>Generate</button>}</span></div>
        <label className="full-field">Description<input value={value('description')} placeholder="Generated from the article if left blank" maxLength={300} onChange={(event) => setField('description', event.target.value)} /></label>
        <label>Language<select value={value('language') || 'en'} onChange={(event) => setField('language', event.target.value)}>
          <option value="en">English</option><option value="tr">Türkçe</option>
        </select></label>
        <label>Publication date<input type="date" value={value('date')} onChange={(event) => setField('date', event.target.value)} /></label>
        <label>Last updated<input type="date" value={value('updatedAt')} onChange={(event) => setField('updatedAt', event.target.value)} /></label>
        <div className="full-field">
          <form className="tag-input" onSubmit={addTags}><label>Tags <input value={tagInput} onChange={(event) => setTagInput(event.target.value)} placeholder="Separate with commas" /></label><button type="submit" disabled={!tagInput.trim()}>Add tags</button></form>
          <div className="tags">{tags.map((tag, index) => <button key={`${tag}-${index}`} type="button" aria-label={`Remove tag ${tag}`} onClick={() => setField('tags', tags.filter((_, position) => position !== index))}>#{tag} ×</button>)}</div>
        </div>
        <label className="check-field"><input type="checkbox" checked={metadata.featured === true} onChange={(event) => setField('featured', event.target.checked)} /> Featured article</label>
      </div>}
    </details>
    <div className="editor-controls">
      <div className="actions" role="group" aria-label="Editor view">
        {(['edit', 'preview', 'split'] as const).map((kind) => <button key={kind} type="button" aria-pressed={mode === kind} onClick={() => setMode(kind)}>{kind === 'edit' ? 'Write' : kind === 'preview' ? 'Preview' : 'Split'}</button>)}
      </div>
      <div className="actions">
        <button type="button" aria-pressed={effectiveRaw} onClick={() => { setRawMode(!effectiveRaw); if (mode === 'preview') setMode('split'); }} disabled={!parsed}>Raw Markdown</button>
        <button type="button" aria-pressed={fullscreen} onClick={() => setFullscreen(!fullscreen)}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
      </div>
    </div>
    <div className={`editors ${mode}`}>
      <div className="edit-pane" hidden={mode === 'preview'}>
        <div className="toolbar" role="group" aria-label="Markdown formatting">
          {tools.map(([label, before, after, sample]) => <button type="button" key={label} onClick={() => editor.current?.insert(before, after, sample)}>{label}</button>)}
          <button type="button" onClick={() => { editor.current?.select(); fileInput.current?.click(); }}>Image…</button>
          <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) chooseImage(file);
            event.target.value = '';
          }} />
        </div>
        {image && <form className="image-form" onSubmit={(event) => { void upload(event); }}>
          <span>{image.name}</span><label>Alt text<input ref={altInput} required maxLength={180} value={alt} onChange={(event) => setAlt(event.target.value)} /></label>
          <button type="submit" disabled={!!running}>Insert image</button><button type="button" onClick={() => setImage(undefined)}>Cancel</button>
        </form>}
        <CodeEditor key={effectiveRaw ? 'raw' : 'body'} ref={editor} value={effectiveRaw ? raw : parsed!.body}
          placeholder={effectiveRaw ? '' : 'Start writing…'}
          onChange={(text) => {
            if (effectiveRaw) updateRaw(text);
            else {
              const current = fields(rawRef.current);
              if (current) updateRaw(rawRef.current.slice(0, rawRef.current.length - current.body.length) + text);
            }
          }} onImage={chooseImage} onSave={saveNow} />
      </div>
      <section className="preview-pane" hidden={mode === 'edit'} aria-label="Article preview">
        <div className="pane-label">Preview</div>
        {previewError ? <p className="error">{previewError}</p> : <div className="preview-article" lang={value('language') || 'en'}>
          {value('title') && <h2>{value('title')}</h2>}
          {value('description') && <p className="muted">{value('description')}</p>}
          <div className="prose" dangerouslySetInnerHTML={{ __html: rendered }} onClick={(event) => {
            const target = event.target as HTMLElement;
            const anchor = target.closest('a');
            if (anchor && (anchor.getAttribute('href') === '#' || !anchor.getAttribute('href')?.startsWith('#'))) event.preventDefault();
          }} />
        </div>}
      </section>
    </div>
    <p className="editor-status"><span>{stats.words} words · {stats.minutes} min read</span><span>Ctrl/⌘ S to save</span></p>
    {review && <ReviewDialog review={review} running={!!running} onCancel={() => setReview(undefined)} onConfirm={() => { void publish(review.token); }} />}
  </section>;
}
