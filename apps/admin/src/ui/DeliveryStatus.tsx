import type { Delivery } from './api.ts';

export function DeliveryStatus({ delivery, onRetry, running }: {
  delivery: Delivery; onRetry?: () => void; running?: boolean;
}) {
  const deleted = delivery.kind === 'delete';
  const headline = delivery.retryToken ? 'Saved locally · Sync needed'
    : delivery.push === 'skipped' ? 'Moved to local trash' : deleted ? 'Removal sent' : 'Publication sent';

  return <div className="delivery" data-pending={!!delivery.retryToken} role="status">
    <div>
      <strong>{headline}</strong>
      <p>{delivery.title}</p>
      {delivery.message && <p className="muted">{delivery.message}</p>}
      {delivery.actionsUrl && <a href={delivery.actionsUrl} target="_blank" rel="noreferrer">View deployment ↗</a>}
    </div>
    {onRetry && <button type="button" onClick={onRetry} disabled={running}>{running ? 'Syncing…' : 'Retry sync'}</button>}
  </div>;
}
