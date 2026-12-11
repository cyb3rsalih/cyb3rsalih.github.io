import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { readMarkdown, slugify, writeMarkdown } from '../shared/content.ts';
import { validateContent } from '../shared/articles.ts';
import { safePath, statIfExists } from '../shared/files.ts';
import { exec } from '../apps/admin/src/server/git.ts';
import { deployment } from '../site.config.ts';
import { project, projectFixture, temporary } from './helpers.ts';

const metadata = {
  title: 'İstanbul ve özgür yazılım', slug: 'istanbul-ve-ozgur-yazilim',
  description: 'A sample.', date: '2026-12-10', category: 'Tooling', tags: ['test'], language: 'tr',
};

test('validates frontmatter, real dates, YAML and Turkish slugs', () => {
  assert.equal(slugify('İstanbul, IĞDIR ve özgür yazılım!'), 'istanbul-igdir-ve-ozgur-yazilim');
  const body = '\n    preserve an indented code block\n';
  assert.equal(readMarkdown(writeMarkdown(metadata, body)).body, body);
  assert.throws(() => readMarkdown(writeMarkdown({ ...metadata, date: '2026-02-29' }, '')), /date/);
  assert.throws(() => readMarkdown(writeMarkdown({ ...metadata, title: '' }, '')), /title/);
  assert.throws(() => readMarkdown('---\ntitle: One\ntitle: Two\n---\n'), /Invalid YAML/);
});

test('rejects duplicate public slugs with filenames', async (t) => {
  const root = await temporary(t);
  await mkdir(join(root, 'content/posts'), { recursive: true });
  for (const name of ['a', 'b']) await writeFile(join(root, 'content/posts', `${name}.md`), writeMarkdown(metadata, 'Example'));
  await assert.rejects(validateContent(root), /content\/posts\/b\.md: Duplicate slug.*a\.md/);
});

test('designated content paths reject traversal and symlinks', async (t) => {
  const root = await temporary(t);
  await mkdir(join(root, 'content'));
  await mkdir(join(root, 'other'));
  await writeFile(join(root, 'other/protected.md'), 'unchanged');
  await symlink(join(root, 'other'), join(root, 'content/posts'), 'junction');
  await assert.rejects(safePath(root, 'content/../other/protected.md'), /Invalid file path/);
  await assert.rejects(safePath(root, 'content/posts/protected.md'), /Unsafe path/);
  await symlink(join(root, 'other/protected.md'), join(root, 'content/linked.md'));
  await assert.rejects(safePath(root, 'content/linked.md'), /Unsafe path/);
  assert.equal(await readFile(join(root, 'other/protected.md'), 'utf8'), 'unchanged');
});

test('deployment computes the Pages origin and base, rejects malformed inputs', () => {
  assert.deepEqual(deployment({ SITE_URL: 'https://alice.github.io', SITE_BASE: '/repo' }), {
    origin: 'https://alice.github.io', base: '/repo/', customDomain: '',
  });
  assert.equal(deployment({ SITE_BASE: '/' }).base, '/');
  assert.throws(() => deployment({ SITE_URL: 'https://example.com/repo' }), /origin/);
  assert.throws(() => deployment({ SITE_BASE: '/repo/../local' }), /absolute path/);
});

test('build outputs subpath links, Markdown, RSS, Pagefind and no private files', async (t) => {
  const { root } = await projectFixture(t);
  const draftSlug = 'legacy-draft';
  await writeFile(join(root, `content/posts/${draftSlug}.md`), writeMarkdown({
    ...metadata, title: 'Legacy private marker', slug: draftSlug, draft: true,
  }, '![Private image](/media/legacy-draft/private.png)'));
  const draftFolder = join(root, '.local-drafts/example/assets');
  await mkdir(draftFolder, { recursive: true });
  await writeFile(join(draftFolder, '../article.md'), 'Local private marker');
  const png = await readFile(join(project, 'assets/posts/building-my-own-infrastructure/build-path.png'));
  await writeFile(join(draftFolder, 'private.png'), png);
  await mkdir(join(root, 'assets/posts/legacy-draft'), { recursive: true });
  await writeFile(join(root, 'assets/posts/legacy-draft/private.png'), png);

  for (let sequence = 0; sequence < 7; sequence++) {
    const slug = `fixture-${sequence}`;
    await writeFile(join(root, `content/posts/${slug}.md`), writeMarkdown({
      ...metadata, slug, title: `Pagination sample ${sequence}`, date: '2026-10-01',
    }, 'Pagination fixture.'));
  }
  const { stdout } = await exec('npm', ['run', 'build'], {
    cwd: root, timeout: 120_000, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', SITE_URL: 'https://alice.github.io', SITE_BASE: '/notes' },
  });
  assert.match(stdout, /Indexed 12 pages/);
  const dist = join(root, 'apps/site/dist');
  const html = (name: string) => readFile(join(dist, name), 'utf8');
  const home = await html('index.html');
  assert.match(home, /href="\/notes\/posts\/notes-on-linux-internals\//);
  assert.match(home, /href="\/notes\/page\/2\//);
  assert.match(home, /\/notes\/_astro\//);
  assert.match(await html('page/2/index.html'), /rel="prev" href="\/notes\//);
  assert.match(await html('order/oldest/index.html'), /Oldest first/);
  assert.match(await html('categories/tooling/index.html'), /Git as a content management system/);
  assert.match(await html('tags/bbs/index.html'), /old internet/);
  const post = await html('posts/building-my-own-infrastructure/index.html');
  assert.match(post, /<table>/);
  assert.match(post, /class="code-frame"/);
  assert.match(post, /class="astro-code/);
  assert.match(post, /data-language="sh"/);
  assert.match(post, /\/notes\/media\/building-my-own-infrastructure\/build-path\.png/);
  assert.match(post, /width="720" height="180" loading="lazy"/);
  const hello = await html('posts/hello-world/index.html');
  assert.match(hello, /class="footnotes"/);
  assert.match(hello, /type="checkbox".*disabled/);
  assert.match(hello, /href="\/notes\/archive\/"/);
  assert.match(await html('posts/a-love-letter-to-the-old-internet/index.html'), /<html lang="tr"/);
  assert.match(await html('search/index.html'), /data-index="\/notes\/pagefind\/pagefind.js"/);
  assert.match(await html('rss.xml'), /https:\/\/alice.github.io\/notes\/posts\/notes-on-linux-internals\//);
  assert.match(await html('sitemap-0.xml'), /https:\/\/alice.github.io\/notes\/posts\/notes-on-linux-internals\//);
  assert.match(await html('robots.txt'), /https:\/\/alice.github.io\/notes\/sitemap.xml/);
  assert.deepEqual(await readFile(join(dist, 'media/building-my-own-infrastructure/build-path.png')), png);
  for (const name of ['.local-drafts', 'admin', 'CNAME', 'media/legacy-draft', 'posts/legacy-draft']) {
    assert.equal(await statIfExists(join(dist, name)), undefined, name);
  }
  assert.ok((await readdir(join(dist, 'pagefind'))).includes('pagefind.js'));
  assert.doesNotMatch(await html('rss.xml'), /Legacy private marker|Local private marker/);
});

test('builds at a custom-domain root with the admin workspace removed', async (t) => {
  const { root } = await projectFixture(t);
  const config = join(root, 'site.config.ts');
  const original = await readFile(config, 'utf8');
  await writeFile(config, original.replace("customDomain: ''", "customDomain: 'archive.example.test'"));
  await rm(join(root, 'apps/admin'), { recursive: true });
  await exec('npm', ['run', 'build'], {
    cwd: root, timeout: 120_000, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', SITE_URL: 'https://alice.github.io', SITE_BASE: '/notes' },
  });
  const dist = join(root, 'apps/site/dist');
  assert.equal(await readFile(join(dist, 'CNAME'), 'utf8'), 'archive.example.test\n');
  const html = await readFile(join(dist, 'index.html'), 'utf8');
  assert.match(html, /rel="canonical" href="https:\/\/archive.example.test\/"/);
  assert.match(html, /href="\/posts\/notes-on-linux-internals\//);
  assert.doesNotMatch(html, /href="\/notes\//);
});
