import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, realpath, rm, symlink, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { siteConfig } from '../../../../site.config.ts';
import { articleLimit, imageLimit, readMarkdown, slugSchema, writeMarkdown } from '../../../../shared/content.ts';
import { inspectBody, inspectImageFile } from '../../../../shared/articles.ts';
import { atomicWrite, safePath, statIfExists } from '../../../../shared/files.ts';
import { draftImage, markPublished, readDraft, revision } from './drafts.ts';
import { exec, git, optionalGit, publishState, remoteInfo } from './git.ts';

const reviewLifetime = 15 * 60 * 1000;
const branchRef = `refs/heads/${siteConfig.branch}`;
const secretPatterns = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_[a-z0-9]{24,}|github_pat_[a-z0-9_]{22,}|(?:AKIA|ASIA)[A-Z0-9]{16}|xox[baprs]-[\w-]{12,}|sk-(?:proj-)?[a-z0-9_-]{22,})\b/i,
  /https?:\/\/[^/\s:@]+:[^/\s@]+@/i,
  /(?:api[_-]?key|secret[_-]?key|access[_-]?token|password)\s*[:=]\s*["']?[A-Za-z0-9_+/-]{16,}/i,
];

interface Material { path: string; bytes?: Buffer; before?: Buffer; mode?: number }
type Operation =
  | { kind: 'publish'; id: string; revision: string }
  | { kind: 'delete'; title: string };
interface Candidate { files: Material[]; message: string; operation: Operation }

async function projectRoot(root: string) {
  const top = await optionalGit(root, ['rev-parse', '--show-toplevel']);
  if (!top || await realpath(top) !== await realpath(root)) {
    throw new Error('Initialize a Git repository at the project root before publishing.');
  }
}

async function publicationCandidate(root: string, id: string, expectedRevision: string): Promise<Candidate> {
  const draft = await readDraft(root, id);
  if (draft.revision !== expectedRevision) throw new Error('The draft changed. Save the current revision and prepare again.');
  const { data, body } = readMarkdown(draft.raw);
  const slug = data.slug;
  if (draft.sourceSlug && draft.sourceSlug !== slug) throw new Error('A published slug cannot be changed in the CMS.');
  const articlePath = `content/posts/${slug}.md`;
  const path = await safePath(root, articlePath);
  const existing = await statIfExists(path) ? await readFile(path) : undefined;
  if (draft.sourceSlug && (!existing || revision(existing) !== draft.sourceHash)) throw new Error('The public article changed after this draft was created.');
  if (!draft.sourceSlug && existing) {
    throw new Error(`The slug "${slug}" is already in use.`);
  }
  const raw = writeMarkdown({ ...data, draft: false }, body);
  if (secretPatterns.some((pattern) => pattern.test(raw))) throw new Error('Possible credential detected in this article. Remove it before publishing.');
  const files: Material[] = [{ path: articlePath, bytes: Buffer.from(raw), before: existing }];
  for (const name of inspectBody(body, slug)) {
    const imagePath = await draftImage(root, id, slug, name);
    const info = imagePath && await statIfExists(imagePath);
    if (!imagePath || !info || info.size > imageLimit) throw new Error(`Missing or oversized image: ${name}`);
    const bytes = await readFile(imagePath);
    inspectImageFile(bytes, name);
    const destination = `assets/posts/${slug}/${name}`;
    const destinationPath = await safePath(root, destination);
    const destInfo = await statIfExists(destinationPath);
    if (destInfo && destInfo.size > imageLimit) throw new Error(`Oversized destination image: ${name}`);
    const before = destInfo ? await readFile(destinationPath) : undefined;
    if (!before?.equals(bytes)) files.push({ path: destination, bytes, before });
  }
  return {
    files, message: `content: ${draft.sourceSlug ? 'update' : 'publish'} ${slug}`,
    operation: { kind: 'publish', id, revision: expectedRevision },
  };
}

async function deletionCandidate(root: string, slug: string): Promise<Candidate> {
  slugSchema.parse(slug);
  const article = `content/posts/${slug}.md`;
  const path = await safePath(root, article);
  const info = await statIfExists(path);
  if (!info) throw new Error('This published article no longer exists.');
  if (info.size > articleLimit) throw new Error('Article exceeds 512 KiB.');
  const before = await readFile(path);
  const { data, body } = readMarkdown(before.toString('utf8'));
  if (data.draft || data.slug !== slug) throw new Error('Choose a published article to delete.');
  const files: Material[] = [{ path: article, before, mode: info.mode }];
  for (const name of inspectBody(body, slug)) {
    const path = `assets/posts/${slug}/${name}`;
    const asset = await safePath(root, path);
    const info = await statIfExists(asset);
    if (!info || info.size > imageLimit) throw new Error(`Missing or oversized image: ${name}`);
    files.push({ path, before: await readFile(asset), mode: info.mode });
  }
  return { files, message: `content: delete ${slug}`, operation: { kind: 'delete', title: data.title } };
}

async function verifyCandidateBuild(snapshot: string) {
  const options = { cwd: snapshot, timeout: 180_000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', CI: 'true' } };
  try {
    await exec('npm', ['run', 'check', '--workspace=@archive/site'], options);
    await exec('npm', ['run', 'build'], options);
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string };
    throw new Error(`Candidate verification failed.\n${(failure.stdout ?? '').slice(-7000)}\n${(failure.stderr ?? '').slice(-5000)}`);
  }
}

async function applyFile(path: string, bytes?: Buffer, mode?: number) {
  if (bytes) await atomicWrite(path, bytes, mode);
  else await unlink(path);
}

function sameContent(current?: Buffer, expected?: Buffer) {
  return current ? !!expected?.equals(current) : expected === undefined;
}

function assertReviewedScope(actual: string[], paths: string[]) {
  if (actual.some((path) => !paths.includes(path))) throw new Error('Git changed files outside the reviewed article.');
  if (!actual.length) throw new Error('The article has no changes to publish.');
}

export function publishing(root: string, verifyBuild = verifyCandidateBuild) {
  let review: (Candidate & { token: string; head: string; tree: string; expires: number }) | undefined;
  let pending: { token: string; operation: Operation; parent: string; commit: string } | undefined;
  let busy = false;

  async function exclusive<T>(action: () => Promise<T>) {
    if (busy) throw new Error('A publication is already running.');
    busy = true;
    try { return await action(); } finally { busy = false; }
  }

  async function deliver(delivery: NonNullable<typeof pending>) {
    const { commit, parent, operation } = delivery;
    const title = operation.kind === 'delete' ? operation.title : undefined;
    let actionsUrl: string | undefined;
    try {
      const [local, remote] = await Promise.all([optionalGit(root, ['rev-parse', '--verify', branchRef]), remoteInfo(root)]);
      actionsUrl = remote.actionsUrl;
      if (local !== commit || ![parent, commit].includes(remote.remoteHead)) throw new Error('HEAD or origin changed. Review the local commit and synchronize manually.');
      if (remote.remoteHead !== commit) {
        try { await git(root, ['push', '--porcelain', 'origin', `${commit}:${branchRef}`]); }
        catch { throw new Error('Git push failed. Check your network, remote credentials and branch rules.'); }
      }
    } catch (error) {
      pending = delivery;
      return { commit, title, push: 'failed', deployment: 'not-confirmed', actionsUrl, retryToken: delivery.token, message: (error as Error).message };
    }
    pending = undefined;
    let message: string | undefined;
    if (operation.kind === 'publish') {
      try { await markPublished(root, operation.id, operation.revision); }
      catch { message = 'Push succeeded. The local draft could not be marked as published.'; }
    }
    return { commit, title, push: 'succeeded', deployment: 'not-confirmed', actionsUrl, message };
  }

  async function prepareCandidate(load: () => Promise<Candidate>) {
    return exclusive(async () => {
      await projectRoot(root);
      review = undefined;
      const candidate = await load();
      const { files, message, operation } = candidate;
      const paths = files.map((file) => file.path);
      const { head, actionsUrl } = await publishState(root, paths);
      const temporary = await mkdtemp(join(tmpdir(), 'archive-publish-'));
      try {
        const gitDirectory = (await git(root, ['rev-parse', '--absolute-git-dir'])).trim();
        const snapshot = join(temporary, 'checkout');
        await mkdir(snapshot);
        const objectPath = (await git(root, ['rev-parse', '--git-path', 'objects'])).trim();
        const objects = join(temporary, 'objects');
        await mkdir(objects);
        const env = {
          GIT_INDEX_FILE: join(temporary, 'index'), GIT_WORK_TREE: snapshot, GIT_DIR: gitDirectory,
          GIT_OBJECT_DIRECTORY: objects, GIT_ALTERNATE_OBJECT_DIRECTORIES: resolve(root, objectPath),
        };
        await git(root, ['read-tree', head], { env });
        await git(root, ['checkout-index', '--all', `--prefix=${snapshot}${sep}`], { env });
        for (const file of files) {
          const destination = await safePath(snapshot, file.path, { createParents: file.bytes !== undefined });
          if (operation.kind === 'delete' && (!(await statIfExists(destination)) ||
            !sameContent(await readFile(destination), file.before))) {
            throw new Error(`The article or one of its assets does not match Git: ${file.path}`);
          }
          await applyFile(destination, file.bytes);
        }
        await git(root, ['add', '--', ...paths], { env });
        const actual = (await git(root, ['diff', '--cached', '--name-only', '-z'], { env })).split('\0').filter(Boolean);
        assertReviewedScope(actual, paths);
        // Build the staged blobs, including any Git line-ending conversion.
        await git(root, ['checkout-index', '--all', '--force', `--prefix=${snapshot}${sep}`], { env });
        const diff = await git(root, ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--stat', '--patch'], { env });
        const tree = (await git(root, ['write-tree'], { env })).trim();
        for (const directory of ['node_modules', 'apps/site/node_modules']) {
          const installed = await realpath(join(root, directory)).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error;
          });
          if (!installed || !(await statIfExists(installed))?.isDirectory()) continue;
          const destination = join(snapshot, directory);
          if (await statIfExists(destination)) throw new Error(`Remove the tracked dependency path ${directory} from Git before publishing.`);
          await symlink(installed, destination, 'junction');
        }
        await verifyBuild(snapshot);
        if (operation.kind === 'publish' && (await readDraft(root, operation.id)).revision !== operation.revision) {
          throw new Error('The draft changed during verification. Prepare it again.');
        }
        review = { token: randomUUID(), ...candidate, head, tree, expires: Date.now() + reviewLifetime };
        return {
          token: review.token, paths: actual, diff, message, actionsUrl, expires: review.expires,
          kind: operation.kind, title: operation.kind === 'delete' ? operation.title : undefined,
        };
      } finally {
        await rm(temporary, { recursive: true, force: true });
      }
    });
  }

  return {
    prepare(id: string, draftRevision: string) {
      return prepareCandidate(() => publicationCandidate(root, id, draftRevision));
    },

    prepareDeletion(slug: string) {
      return prepareCandidate(() => deletionCandidate(root, slug));
    },

    async confirm(token: string) {
      return exclusive(async () => {
        const approved = review;
        if (!approved || approved.token !== token || approved.expires < Date.now()) throw new Error('The publication review expired. Prepare it again.');
        review = undefined;
        const { operation } = approved;
        if (operation.kind === 'publish' && (await readDraft(root, operation.id)).revision !== operation.revision) {
          throw new Error('The draft changed after review. Prepare it again.');
        }
        const paths = approved.files.map((file) => file.path);
        await publishState(root, paths, approved.head);
        const touched: Material[] = [];
        let commit = '';
        try {
          for (const file of approved.files) {
            const destination = await safePath(root, file.path, { createParents: file.bytes !== undefined });
            const current = await statIfExists(destination) ? await readFile(destination) : undefined;
            if (!sameContent(current, file.before)) throw new Error(`Local file changed: ${file.path}`);
            await applyFile(destination, file.bytes);
            touched.push(file);
          }
          await git(root, ['add', '--', ...paths]);
          if ((await git(root, ['write-tree'])).trim() !== approved.tree) throw new Error('The current index differs from the approved tree.');
          await git(root, ['commit', '--only', '-m', approved.message, '--', ...paths]);
          commit = (await git(root, ['rev-parse', 'HEAD'])).trim();
        } catch (error) {
          const head = await optionalGit(root, ['rev-parse', 'HEAD']);
          if (head === approved.head && touched.length) {
            await git(root, ['restore', '--staged', `--source=${approved.head}`, '--', ...touched.map(({ path }) => path)]).catch(() => {});
            for (const file of touched) {
              const destination = await safePath(root, file.path);
              const current = await statIfExists(destination) ? await readFile(destination) : undefined;
              if (sameContent(current, file.bytes)) await applyFile(destination, file.before, file.mode);
            }
          }
          const reason = error instanceof Error && !('stderr' in error) ? error.message : 'Git could not create the commit. Check your Git identity, signing configuration and file status.';
          throw new Error(operation.kind === 'publish' ? `${reason} The draft is still saved locally.` : reason);
        }
        const [tree, parent] = await Promise.all([
          git(root, ['rev-parse', `${commit}^{tree}`]).then((value) => value.trim()),
          git(root, ['rev-parse', `${commit}^`]).then((value) => value.trim()),
        ]);
        if (tree !== approved.tree || parent !== approved.head) {
          throw new Error(`Commit ${commit} exists locally and differs from the review. Inspect it before taking any further Git action.`);
        }
        return deliver({ token: randomUUID(), operation, parent, commit });
      });
    },

    async retry(token: string) {
      return exclusive(async () => {
        if (!pending || pending.token !== token) throw new Error('No approved push to retry. Check the Git status.');
        return deliver(pending);
      });
    },
  };
}
