import type { Delivery } from './api.ts';

export function DeliveryStatus({ delivery }: { delivery: Delivery }) {
  return <div className="delivery" role="status">
    {delivery.title && <div>{delivery.push === 'succeeded' ? 'Deletion pushed' : 'Deletion committed locally'} · {delivery.title}</div>}
    <div>Commit <code>{delivery.commit.slice(0, 12)}</code> · Push {delivery.push === 'succeeded' ? 'succeeded' : 'failed'}</div>
    <div>Pages deployment unconfirmed.{delivery.message && ` ${delivery.message}`}</div>
    {delivery.actionsUrl && <a href={delivery.actionsUrl} target="_blank" rel="noreferrer">Open GitHub Actions ↗</a>}
  </div>;
}
