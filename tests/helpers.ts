import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestContext } from 'node:test';
import sharp from 'sharp';
import { writeMarkdown } from '../shared/content.ts';
import { statIfExists } from '../shared/files.ts';

const project = fileURLToPath(new URL('..', import.meta.url));

const articles = [
  {
    slug: 'fixture-infrastructure', title: 'Infrastructure fixture', category: 'Infrastructure',
    date: '2026-12-10', tags: ['systems'], language: 'en',
    body: '## Inventory\n\n| Host | Role |\n| --- | --- |\n| Example | Archive |\n\n```sh\nprintf example\n```\n\n![Fixture diagram](/media/fixture-infrastructure/diagram.png)\n',
  },
  {
    slug: 'fixture-markdown', title: 'Markdown fixture', category: 'Tooling',
    date: '2026-11-02', tags: ['markdown'], language: 'en',
    body: 'A sample footnote.[^note]\n\n- [x] Read the [archive](/archive/)\n\n[^note]: Fixture footnote.\n',
  },
  {
    slug: 'fixture-turkish', title: 'Eski internet', category: 'Culture',
    date: '2026-11-14', tags: ['bbs'], language: 'tr',
    body: 'Arşiv dizini için Türkçe arama örneği.\n',
  },
];

export async function temporary(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'retro-archive-tests-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

export async function projectFixture(t: TestContext) {
  const temp = await temporary(t);
  const root = join(temp, 'project');
  await mkdir(root);
  for (const name of ['apps/site', 'apps/admin/package.json', 'shared', 'scripts', 'site.config.ts', 'package.json', 'package-lock.json', '.gitignore']) {
    await cp(join(project, name), join(root, name), {
      recursive: true, filter: (path) => !/(?:^|[/\\])(?:node_modules|dist|\.astro)(?:$|[/\\])/.test(path),
    });
  }
  for (const name of ['node_modules', 'apps/site/node_modules']) {
    if ((await statIfExists(join(project, name)))?.isDirectory()) await symlink(join(project, name), join(root, name), 'junction');
  }
  await mkdir(join(root, 'content/posts'), { recursive: true });
  for (const { body, ...data } of articles) {
    await writeFile(join(root, `content/posts/${data.slug}.md`), writeMarkdown({ ...data, description: 'Test fixture.' }, body));
  }
  const assets = join(root, 'assets/posts/fixture-infrastructure');
  await mkdir(assets, { recursive: true });
  await sharp({ create: { width: 8, height: 4, channels: 3, background: '#486c3a' } }).png().toFile(join(assets, 'diagram.png'));
  return { root, temp };
}
