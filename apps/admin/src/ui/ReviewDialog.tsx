import { useEffect, useRef } from 'react';
import type { Review } from './api.ts';

export function ReviewDialog({ review, running, onCancel, onConfirm }: {
  review: Review | { kind: 'draft'; title: string }; running: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const focus = useRef<HTMLElement | null>(null);
  const publishing = review.kind === 'publish';
  const local = review.kind === 'draft' || review.localOnly;
  useEffect(() => {
    focus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.showModal();
    return () => { focus.current?.focus(); };
  }, []);

  return <dialog ref={dialog} className="review" aria-labelledby="review-title" onCancel={(event) => { event.preventDefault(); if (!running) onCancel(); }}>
    <h2 id="review-title">{publishing ? 'Publish article' : review.kind === 'draft' ? 'Delete draft?' : 'Remove article?'}</h2>
    <p className="review-article">{review.title}</p>
    <p className="muted">{local ? 'The files will move to local trash.'
      : publishing ? 'Send this version to your site. If sync is unavailable, the version is saved here for retry.'
        : 'Send the removal to your site. If sync is unavailable, the removal is saved here for retry.'}</p>
    {review.kind !== 'draft' && <details>
      <summary>{review.paths.length} {review.paths.length === 1 ? 'file' : 'files'}{review.diff && ' · View changes'}</summary>
      <ul>{review.paths.map((path) => <li key={path}>{path}</li>)}</ul>
      {review.diff && <pre tabIndex={0} aria-label="Proposed Git diff">{review.diff}</pre>}
    </details>}
    <div className="actions">
      <button type="button" onClick={onCancel} disabled={running} autoFocus>Cancel</button>
      <button type="button" className={publishing ? 'primary' : 'danger'} onClick={onConfirm} disabled={running}>
        {running ? (local ? 'Removing…' : 'Syncing…') : publishing ? 'Publish to site' : local ? 'Move to trash' : 'Remove from site'}
      </button>
    </div>
  </dialog>;
}
