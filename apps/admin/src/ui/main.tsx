import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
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

const Editor = lazy(() => import('./Editor.tsx'));

const stamp = (value: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

function App() {
  const [data, setData] = useState<Dashboard>();
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState('');
  const [remote, setRemote] = useState('');
  const [remoteUrl, setRemoteUrl] = useState<string>();
  const [running, setRunning] = useState('');
  const [delivery, setDelivery] = useState<Delivery>();
  const [review, setReview] = useState<Review>();

  const refresh = useCallback(async () => {
    try { setData(await api<Dashboard>('dashboard')); }
    catch (failure) { setError(errorMessage(failure)); }
  }, []);

  async function checkRemote() {
    setRunning('remote');
    setRemote('');
    try {
      const result = await api<Remote>('remote');
      setRemote(result.state);
      setRemoteUrl(result.actionsUrl);
    } catch (failure) { setRemote(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!data?.git.hasOrigin || draft) return;
    let active = true;
    api<Remote>('remote').then((result) => {
      if (active) { setRemote(result.state); setRemoteUrl(result.actionsUrl); }
    }).catch((failure) => { if (active) setRemote(errorMessage(failure)); });
    return () => { active = false; };
  }, [data?.git.hasOrigin, data?.git.head, draft]);

  async function open(id?: string, slug?: string) {
    setRunning('editor');
    setError('');
    try {
      setDraft(id ? await api<Draft>(`drafts/${id}`) : await api<Draft>('drafts', 'POST', slug ? { sourceSlug: slug } : {}));
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  async function prepareDeletion(slug: string) {
    setRunning('prepare-delete');
    setError('');
    try { setReview(await api<Review>('publish/prepare-delete', 'POST', { slug })); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setRunning(''); }
  }

  async function send(kind: 'confirm' | 'retry', token: string) {
    setRunning('push');
    setError('');
    try {
      setDelivery(await api<Delivery>(`publish/${kind}`, 'POST', { token }));
      setReview(undefined);
      await refresh();
    }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setReview(undefined); setRunning(''); }
  }

  function close(result?: Delivery) {
    setDraft(undefined);
    if (result) setDelivery(result);
    void refresh();
  }

  const categories = [...new Set(data?.published.map((post) => post.category))].sort();
  const recent = data && [
    ...data.drafts.map((entry) => ({ ...entry, label: 'Draft', open: () => open(entry.id) })),
    ...data.published.map((entry) => ({ ...entry, label: 'Published', open: () => open(undefined, entry.slug) })),
  ].sort((a, b) => b.modified.localeCompare(a.modified)).slice(0, 5);
  const published = data?.published.toSorted((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="cms-header"><div className="cms-shell header-inner">
      <div className="branding"><span aria-hidden="true">&gt;_</span> {siteConfig.name} <b>/</b> CMS</div>
      <div className="host"><span aria-hidden="true">■</span> {location.hostname}</div>
    </div></header>
    <main className="cms-shell" id="main" tabIndex={-1}>
      {draft ? <Suspense fallback={<p role="status">Opening editor…</p>}><Editor key={draft.id} draft={draft} categories={categories} onExit={close} /></Suspense> : <>
        <div className="dashboard-title">
          <div><p className="prompt">$ git status</p><h1>Publishing desk<span aria-hidden="true">_</span></h1></div>
          <button type="button" className="primary" onClick={() => { void open(); }} disabled={!!running || !data}>+ New article</button>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        {delivery && <><DeliveryStatus delivery={delivery} />{delivery.retryToken && <button type="button" onClick={() => { void send('retry', delivery.retryToken!); }} disabled={!!running}>Retry push</button>}</>}
        {running === 'prepare-delete' && <p role="status">Checking the removal…</p>}
        {!data && !error && <p role="status">Reading local files…</p>}
        {!data && error && <button type="button" onClick={() => { setError(''); void refresh(); }}>Retry dashboard</button>}
        {data && <div className="dashboard-grid">
          <div className="dashboard-articles">
            <section className="panel" aria-labelledby="drafts-heading">
              <h2 id="drafts-heading">./drafts/ <span>{data.drafts.length}</span></h2>
              {data.drafts.length === 0 ? <p className="muted empty">No local drafts.</p> : <ul className="file-list">
                {data.drafts.map((item) => <li key={item.id}><button type="button" onClick={() => { void open(item.id); }} disabled={!!running}>{item.title}</button><time dateTime={item.modified}>{stamp(item.modified)}</time></li>)}
              </ul>}
            </section>
            <section className="panel" aria-labelledby="published-heading">
              <h2 id="published-heading">./posts/ <span>{published!.length}</span></h2>
              {published!.length === 0 ? <p className="muted empty">No published articles.</p> : <ul className="file-list">
                {published!.map((item) => <li key={item.slug}>
                  <button type="button" onClick={() => { void open(undefined, item.slug); }} disabled={!!running}>{item.title}</button>
                  <div className="post-actions">
                    <time dateTime={item.date}>{item.date}</time>
                    <button type="button" className="delete-post" aria-label={`Delete ${item.title}`}
                      onClick={() => { void prepareDeletion(item.slug); }} disabled={!!running || !!delivery?.retryToken}>Delete…</button>
                  </div>
                </li>)}
              </ul>}
            </section>
          </div>
          <aside className="dashboard-sidebar">
            <section className="panel git-panel" aria-labelledby="git-heading">
              <h2 id="git-heading">Git</h2>
              <dl>
                <div><dt>Branch</dt><dd>{data.git.branch || 'Unavailable'}</dd></div>
                <div><dt>Working tree</dt><dd>{!data.git.head ? 'No initial commit' : data.git.changes.length ? 'Changes present' : 'Clean'}</dd></div>
                <div><dt>Uncommitted</dt><dd>{data.git.changes.length}</dd></div>
                <div><dt>Unpushed</dt><dd>{data.git.ahead ?? 'Unknown'}{data.git.behind ? ` · ${data.git.behind} behind` : ''}</dd></div>
                <div><dt>Upstream</dt><dd>{data.git.upstream || 'Unconfigured'}</dd></div>
                <div><dt>Remote</dt><dd>{data.git.hasOrigin ? remote || 'Checking origin…' : 'No origin'}</dd></div>
              </dl>
              {data.git.changes.length > 0 && <details><summary>Working tree changes</summary><pre tabIndex={0}>{data.git.changes.join('\n')}</pre></details>}
              <div className="actions">
                <button type="button" onClick={() => { void refresh(); }} disabled={!!running}>Refresh Git</button>
                <button type="button" onClick={() => { void checkRemote(); }} disabled={!!running || !data.git.hasOrigin}>{running === 'remote' ? 'Checking…' : 'Check origin'}</button>
              </div>
              {remoteUrl && <p><a href={remoteUrl} target="_blank" rel="noreferrer">GitHub Actions ↗</a></p>}
            </section>
            <section className="panel" aria-labelledby="recent-heading">
              <h2 id="recent-heading">Recently modified</h2>
              {recent?.length ? <ul className="file-list recent">
                {recent.map((item) => <li key={`id` in item ? item.id : item.slug}><button type="button" onClick={() => { void item.open(); }} disabled={!!running}>{item.title}</button><span>{item.label} · <time dateTime={item.modified}>{stamp(item.modified)}</time></span></li>)}
              </ul> : <p className="muted empty">No recent articles.</p>}
            </section>
          </aside>
        </div>}
      </>}
      {review && <ReviewDialog review={review} running={!!running} onCancel={() => setReview(undefined)}
        onConfirm={() => { void send('confirm', review.token); }} />}
    </main>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
