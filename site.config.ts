export const siteConfig = {
  name: '/dev/null',
  nickname: 'operator',
  hostname: 'devnull',
  description: 'An independent archive of technical notes and old internet culture.',
  domain: 'https://cyb3rsalih.github.io',
  basePath: '/',
  customDomain: '',
  repository: 'https://github.com/cyb3rsalih/cyb3rsalih.github.io' as string,
  branch: 'main',
  language: 'en' as 'en' | 'tr',
  pageSize: 10,
  socials: [] as { label: string; url: string }[],
  about: 'A personal technical archive for writing about systems, infrastructure, software, and the old internet.',
  now: 'This archive currently contains five demo articles that exercise the publishing system.',
} as const;

export function deployment(env = process.env) {
  const customDomain = siteConfig.customDomain.trim();
  const domain = new URL(customDomain ? `https://${customDomain}` : (env.SITE_URL || siteConfig.domain));
  if (!['http:', 'https:'].includes(domain.protocol) || domain.pathname !== '/' || domain.username || domain.password || domain.search || domain.hash) {
    throw new Error('SITE_URL must be an HTTP(S) origin, without a path, credentials, or query.');
  }
  if (customDomain && !/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(customDomain)) {
    throw new Error('customDomain must be a hostname such as notes.example.com.');
  }
  const setting = env.SITE_BASE ?? siteConfig.basePath;
  if (!/^\/(?:[\w.-]+\/)*(?:[\w.-]+)?$/.test(setting) || setting.split('/').some((part) => part === '.' || part === '..')) {
    throw new Error('SITE_BASE must be / or an absolute path such as /notes/.');
  }
  const base = customDomain || setting === '/' ? '/' : `/${setting.split('/').filter(Boolean).join('/')}/`;
  return { origin: domain.origin, base, customDomain };
}
