import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { siteConfig } from '../../../../site.config.ts';
import { statIfExists } from '../../../../shared/files.ts';

export const exec = promisify(execFile);
const branchRef = `refs/heads/${siteConfig.branch}`;
const systemEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_(?:DIR|COMMON_DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|NAMESPACE|CONFIG|PREFIX)/.test(name)));

export async function git(root: string, args: string[], options: { env?: NodeJS.ProcessEnv; timeout?: number } = {}) {
  const { stdout } = await exec('git', [
    '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always',
    '-c', 'protocol.ssh.allow=always', '-c', 'protocol.file.allow=always',
    '-c', 'core.hooksPath=/dev/null', ...args,
  ], {
    cwd: root, env: { ...systemEnv, GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1', ...options.env },
    timeout: options.timeout ?? 30_000, maxBuffer: 12 * 1024 * 1024,
  });
  return stdout;
}

export async function optionalGit(root: string, args: string[]) {
  try { return (await git(root, args)).trim(); } catch { return ''; }
}

export function actionsLink(remote: string) {
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(remote);
  return match ? `https://github.com/${match[1]}/actions/workflows/deploy.yml` : undefined;
}

export async function remoteInfo(root: string) {
  const [fetchUrl, push] = await Promise.all([
    optionalGit(root, ['remote', 'get-url', 'origin']),
    optionalGit(root, ['remote', 'get-url', '--push', '--all', 'origin']),
  ]);
  if (!fetchUrl) throw new Error('No origin is configured. Add the repository remote and retry sync.');
  const pushUrls = push.split('\n');
  if (pushUrls.length !== 1 || pushUrls[0] !== fetchUrl) throw new Error('Use the same single origin URL for fetch and push.');
  if (!fetchUrl || !/^(?:https:\/\/[^@/]+\/|ssh:\/\/|[\w.-]+@[\w.-]+:|(?:\/|\.\.?\/)[^\r\n]+)/.test(fetchUrl)) {
    throw new Error('Use an SSH or credential-helper HTTPS origin URL, or a local test remote.');
  }
  let output: string;
  try {
    output = await git(root, ['ls-remote', '--exit-code', 'origin', branchRef], { timeout: 10_000 });
  } catch (error) {
    if ((error as { code?: number }).code === 2) throw new Error(`origin has no ${branchRef}. Push the initial project manually.`);
    throw new Error('Could not read origin. Check the connection and your configured Git credentials.');
  }
  const [remoteHead, ref] = output.trim().split('\t');
  if (ref !== branchRef || !/^[0-9a-f]{40,64}$/.test(remoteHead)) throw new Error('Unexpected origin response.');
  return { remoteHead, actionsUrl: actionsLink(fetchUrl) };
}

export async function gitStatus(root: string) {
  const [branch, head, status, upstream, hasOrigin] = await Promise.all([
    optionalGit(root, ['branch', '--show-current']),
    optionalGit(root, ['rev-parse', '--verify', 'HEAD']),
    optionalGit(root, ['status', '--porcelain=v1', '--untracked-files=all']),
    optionalGit(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']),
    optionalGit(root, ['remote', 'get-url', 'origin']).then(Boolean),
  ]);
  const tracked = upstream ? await optionalGit(root, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}']) : '';
  const [ahead, behind] = tracked ? tracked.split(/\s+/).map(Number) : [null, null];
  return { branch, head, changes: status.split('\n').filter(Boolean), upstream, ahead, behind, hasOrigin };
}

export async function trackedArchivePaths(root: string, paths: string[]) {
  const [index, head] = await Promise.all([
    git(root, ['ls-files', '--cached', '-z', '--', ...paths]),
    git(root, ['ls-tree', '-r', '--name-only', '-z', 'HEAD', '--', ...paths]),
  ]);
  return new Set((index + head).split('\0').filter(Boolean));
}

export async function publishState(root: string, paths: string[], expectedHead?: string) {
  const [branch, head, gitDirectory, conflicts, staged] = await Promise.all([
    git(root, ['branch', '--show-current']).then((value) => value.trim()),
    git(root, ['rev-parse', '--verify', 'HEAD']).then((value) => value.trim()),
    git(root, ['rev-parse', '--absolute-git-dir']).then((value) => value.trim()),
    git(root, ['ls-files', '--unmerged']),
    git(root, ['diff', '--cached', '--name-only']),
  ]).catch(() => { throw new Error('Initialize a Git repository and commit the project before publishing.'); });
  if (branch !== siteConfig.branch) throw new Error(`Switch to the ${siteConfig.branch} branch before publishing.`);
  if (expectedHead && head !== expectedHead) throw new Error('HEAD changed after review. Prepare the publication again.');
  const markers = await Promise.all(['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer', 'BISECT_START'].map((name) => statIfExists(join(gitDirectory, name))));
  if (conflicts || markers.some(Boolean)) throw new Error('Resolve the in-progress Git operation before publishing.');
  if (staged) throw new Error('Finish your staged changes before publishing.');
  const changes = paths.length ? await git(root, ['status', '--porcelain=v1', '-z', '--ignored', '--untracked-files=all', '--', ...paths]) : '';
  if (changes.split('\0').filter(Boolean).some((entry) => !entry.startsWith('?? '))) {
    throw new Error('The article or one of its assets has local changes or is ignored by Git. Review those files before publishing.');
  }
  return head;
}
