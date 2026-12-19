import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-ext-400.css';
import '@fontsource/ibm-plex-mono/latin-ext-600.css';
import '../../../../shared/theme.css';
import '../../../../shared/article.css';
import './admin.css';
import { siteConfig } from '../../../../site.config.ts';
import { api, errorMessage } from './api.ts';
import type { Dashboard, Delivery, Draft, Remote, Review } from './api.ts';
import { DeliveryStatus } from './DeliveryStatus.tsx';
import { ReviewDialog } from './ReviewDialog.tsx';

const loadEditor = () => import('./Editor.tsx');
const Editor = lazy(loadEditor);
const dateLabel = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const searchable = (text: string) => text.toLowerCase().replaceAll('ı', 'i').normalize('NFKD').replace(/\p{M}/gu, '');
type DraftRow = Dashboard['drafts'][number];

function App() {
  const [data, setData] = useState<Dashboard>();
  const [draft, setDraft] = useState<Draft>();
  const [section, setSection] = useState<'drafts' | 'published'>('drafts');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [remote, setRemote] = useState<Remote>();
  const [remoteError, setRemoteError] = useState('');
  const [running, setRunning] = useState('');
  const [delivery, setDelivery] = useState<Delivery>();
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState<Review>();
  const [draftRemoval, setDraftRemoval] = useState<DraftRow>();
  const listScroll = useRef(0);

  const refresh = useCallback(async () => {
    try { setData(await api<Dashboard>('dashboard')); }
    catch (failure) { setError(errorMessage(failure)); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useLayoutEffect(() => {
    window.scrollTo(0, draft ? 0 : listScroll.current);
  }, [draft]);

  async function checkRemote() {
    setRunning('remote');
    setRemoteError('');
    try { setRemote(await api<Remote>('remote')); }
    catch (failure) { setRemote(undefined); setRemoteError(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  async function open(id?: string, slug?: string) {
    setRunning('editor');
    setError('');
    try {
      const [article] = await Promise.all([id
        ? api<Draft>(`drafts/${id}`)
        : api<Draft>('drafts', 'POST', slug ? { sourceSlug: slug } : {}), loadEditor()]);
      listScroll.current = window.scrollY;
      setDraft(article);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  async function prepareDeletion(slug: string) {
    setRunning('prepare-delete');
    setError('');
    setNotice('');
    try { setReview(await api<Review>('publish/prepare-delete', 'POST', { slug })); }
    catch (failure) { setError(errorMessage(failure)); window.scrollTo(0, 0); }
    finally { setRunning(''); }
  }

  async function send(kind: 'confirm' | 'retry', token: string) {
    setRunning('sync');
    setError('');
    setNotice('');
    try {
      setDelivery(await api<Delivery>(`publish/${kind}`, 'POST', { token }));
      await refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      window.scrollTo(0, 0);
      await refresh();
    } finally {
      setReview(undefined);
      setRunning('');
    }
  }

  async function removeDraft(item: DraftRow) {
    setRunning('delete-draft');
    setError('');
    try {
      await api(`drafts/${item.id}`, 'DELETE', { revision: item.revision });
      setNotice(`Moved “${item.title}” to local trash.`);
    } catch (failure) { setError(errorMessage(failure)); window.scrollTo(0, 0); }
    finally {
      setDraftRemoval(undefined);
      await refresh();
      setRunning('');
    }
  }

  function close(result?: Delivery) {
    setDraft(undefined);
    if (result) {
      listScroll.current = 0;
      setDelivery(result);
      setSection('published');
      setQuery('');
    }
    void refresh();
  }

  const pending = data?.pending ?? (delivery?.retryToken ? delivery : undefined);
  const status = pending ?? delivery;
  const categories = [...new Set(data?.published.map((post) => post.category))].sort();
  const published = data?.published.toSorted((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  const needle = searchable(query.trim());
  const matches = (value: string) => !needle || searchable(value).includes(needle);
  const rows = section === 'drafts'
    ? (data?.drafts ?? []).filter(({ title }) => matches(title)).map((item) => ({
      key: item.id, title: item.title, date: item.modified, label: item.sourceSlug ? 'Revision' : '',
      edit: () => open(item.id), remove: () => setDraftRemoval(item),
    }))
    : (published ?? []).filter(({ title, category }) => matches(`${title} ${category}`)).map((item) => ({
      key: item.slug, title: item.title, date: item.date, label: item.tracked ? item.category : 'Local only',
      edit: () => open(undefined, item.slug), remove: () => prepareDeletion(item.slug),
    }));
  const loadingMessage = running === 'prepare-delete' ? 'Preparing removal…' : running === 'editor' ? 'Opening editor…' : '';

  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="cms-header"><div className="cms-shell header-inner">
      <div className="branding"><span aria-hidden="true">&gt;_</span> {siteConfig.name}</div>
      <span className="host">Local admin</span>
    </div></header>
    <main className="cms-shell" id="main" tabIndex={-1}>
      {draft ? <Suspense fallback={<p role="status">Opening editor…</p>}>
        <Editor key={draft.id} draft={draft} categories={categories} pendingSync={!!pending} onExit={close} />
      </Suspense> : <div className="desk">
        <div className="dashboard-title">
          <h1>Writing desk</h1>
          <button type="button" className="primary" onClick={() => { void open(); }} disabled={!!running || !data}>+ New article</button>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status" className="notice">{notice}</p>}
        {status && <DeliveryStatus delivery={status} running={running === 'sync'}
          onRetry={status.retryToken ? () => { void send('retry', status.retryToken!); } : undefined} />}
        {loadingMessage && <p className="muted" role="status">{loadingMessage}</p>}
        {!data && !error && <p role="status">Loading your articles…</p>}
        {!data && error && <button type="button" onClick={() => { setError(''); void refresh(); }}>Retry</button>}
        {data && <>
          <details className="connection">
            <summary>Repository details</summary>
            <div>
              <p>{data.git.branch || 'No branch'} · {data.git.changes.length} local changes
                {data.git.ahead ? ` · ${data.git.ahead} ahead` : ''}{data.git.behind ? ` · ${data.git.behind} behind` : ''}</p>
              {remote && <p>{remote.state} {remote.actionsUrl && <a href={remote.actionsUrl} target="_blank" rel="noreferrer">View deployment ↗</a>}</p>}
              {remoteError && <p role="alert">{remoteError}</p>}
              <div className="actions">
                <button type="button" onClick={() => { setRemote(undefined); setRemoteError(''); void refresh(); }} disabled={!!running}>Refresh status</button>
                <button type="button" onClick={() => { void checkRemote(); }} disabled={!!running || !data.git.hasOrigin}>{running === 'remote' ? 'Checking…' : 'Check connection'}</button>
              </div>
              {!!data.git.changes.length && <details><summary>Changed files</summary><pre tabIndex={0}>{data.git.changes.join('\n')}</pre></details>}
            </div>
          </details>
          <section className="article-shelf" aria-label="Manage articles">
            <div className="shelf-tools">
              <div className="shelf-tabs" role="group" aria-label="Article list">
                <button type="button" aria-pressed={section === 'drafts'} onClick={() => setSection('drafts')}>Drafts <span>{data.drafts.length}</span></button>
                <button type="button" aria-pressed={section === 'published'} onClick={() => setSection('published')}>Archive <span>{published?.length}</span></button>
              </div>
              <label className="shelf-search"><span className="sr-only">Find an article</span>
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an article…" />
              </label>
            </div>
            {rows.length > 0 ? <ul className="file-list">
              {rows.map((item) => <li key={item.key}>
                <div className="file-detail">
                  <button type="button" className="file-title" onClick={() => { void item.edit(); }} disabled={!!running}>{item.title}</button>
                  <p><time dateTime={item.date}>{dateLabel.format(new Date(item.date.length === 10 ? `${item.date}T12:00:00` : item.date))}</time>
                    {item.label && <span> · {item.label}</span>}</p>
                </div>
                <div className="post-actions">
                  <button type="button" aria-label={`Edit ${item.title}`} onClick={() => { void item.edit(); }} disabled={!!running}>Edit</button>
                  <button type="button" className="delete-post" aria-label={`Delete ${item.title}`} onClick={() => { void item.remove(); }} disabled={!!running}>Delete</button>
                </div>
              </li>)}
            </ul> : <p className="muted empty">{needle ? 'No articles match your search.' : section === 'drafts' ? 'No saved drafts yet.' : 'The archive is empty.'}</p>}
          </section>
        </>}
      </div>}
      {review && <ReviewDialog review={review} running={!!running} onCancel={() => setReview(undefined)}
        onConfirm={() => { void send('confirm', review.token); }} />}
      {draftRemoval && <ReviewDialog review={{ kind: 'draft', title: draftRemoval.title }} running={!!running}
        onCancel={() => setDraftRemoval(undefined)} onConfirm={() => { void removeDraft(draftRemoval); }} />}
    </main>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
