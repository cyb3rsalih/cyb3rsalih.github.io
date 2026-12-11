import { fileURLToPath } from 'node:url';
import { validateContent } from '../shared/articles.ts';

try {
  const posts = await validateContent(fileURLToPath(new URL('..', import.meta.url)));
  console.log(`Validated ${posts.filter(({ data }) => !data.draft).length} public articles.`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
