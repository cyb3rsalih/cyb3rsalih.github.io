import { useEffect, useRef } from 'react';
import type { Review } from './api.ts';

export function ReviewDialog({ review, running, onCancel, onConfirm }: {
  review: Review; running: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const deleting = review.kind === 'delete';
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} className="review" aria-labelledby="review-title" onCancel={(event) => { event.preventDefault(); if (!running) onCancel(); }}>
    <h2 id="review-title">{deleting ? 'Review article deletion' : 'Review and publish'}</h2>
    {deleting && <p>Delete <strong>{review.title}</strong> and the files listed below from the archive.</p>}
    <p>Content validation, site checks and static build passed.</p>
    <p><code>{review.message}</code></p>
    <ul>{review.paths.map((path) => <li key={path}>{path}</li>)}</ul>
    <pre tabIndex={0} aria-label="Proposed Git diff">{review.diff}</pre>
    <div className="actions">
      <button type="button" onClick={onCancel} disabled={running} autoFocus>Cancel</button>
      <button type="button" className={deleting ? 'danger' : 'primary'} onClick={onConfirm} disabled={running}>
        {deleting ? (running ? 'Deleting…' : 'Delete and push') : (running ? 'Publishing…' : 'Commit and push')}
      </button>
    </div>
  </dialog>;
}
