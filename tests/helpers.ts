import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestContext } from 'node:test';
import { statIfExists } from '../shared/files.ts';

export const project = fileURLToPath(new URL('..', import.meta.url));

export async function temporary(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'retro-archive-tests-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

export async function projectFixture(t: TestContext) {
  const temp = await temporary(t);
  const root = join(temp, 'project');
  await mkdir(root);
  for (const name of ['apps/site', 'apps/admin/package.json', 'assets', 'content', 'shared', 'scripts', 'site.config.ts', 'package.json', 'package-lock.json', '.gitignore']) {
    await cp(join(project, name), join(root, name), {
      recursive: true, filter: (path) => !/(?:^|[/\\])(?:node_modules|dist|\.astro)(?:$|[/\\])/.test(path),
    });
  }
  for (const name of ['node_modules', 'apps/site/node_modules']) {
    if ((await statIfExists(join(project, name)))?.isDirectory()) await symlink(join(project, name), join(root, name), 'junction');
  }
  return { root, temp };
}
