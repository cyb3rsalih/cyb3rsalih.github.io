import type { createDraft, listDrafts } from '../server/drafts.ts';
import type { gitStatus, remoteInfo } from '../server/git.ts';
import type { publishing } from '../server/publish.ts';
import type { PostData } from '../../../../shared/content.ts';

export type Draft = Awaited<ReturnType<typeof createDraft>>;
export type Dashboard = {
  published: (PostData & { modified: string })[];
  drafts: Awaited<ReturnType<typeof listDrafts>>;
  git: Awaited<ReturnType<typeof gitStatus>>;
};
export type Remote = Awaited<ReturnType<typeof remoteInfo>> & { state: string };
export type Review = Awaited<ReturnType<ReturnType<typeof publishing>['prepare']>>;
export type Delivery = Awaited<ReturnType<ReturnType<typeof publishing>['confirm']>>;

let session: Promise<{ csrf: string }> | undefined;
export async function api<T>(path: string, method = 'GET', body?: object | File, signal?: AbortSignal): Promise<T> {
  const headers = new Headers();
  if (method !== 'GET') {
    session ??= fetch('/api/session').then((result) => {
      if (!result.ok) throw new Error('Could not start the local CMS session.');
      return result.json();
    }).catch((error) => { session = undefined; throw error; });
    headers.set('X-Archive-CSRF', (await session!).csrf);
  }
  if (body instanceof File) {
    headers.set('Content-Type', body.type || 'application/octet-stream');
    headers.set('X-File-Name', encodeURIComponent(body.name.slice(0, 100)));
  } else if (body) headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api/${path}`, {
    method, headers, signal, body: body instanceof File ? body : body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 403) session = undefined;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error ?? `Request returned HTTP ${response.status}.`);
  return payload as T;
}

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
