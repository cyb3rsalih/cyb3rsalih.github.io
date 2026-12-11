import { fileURLToPath } from 'node:url';
import { createAdmin } from './http.ts';

const port = Number(process.env.ADMIN_PORT ?? '4322');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('ADMIN_PORT must be a port from 1024 to 65535.');
const root = fileURLToPath(new URL('../../../..', import.meta.url));
const ui = fileURLToPath(new URL('../../dist', import.meta.url));
const app = await createAdmin(root, port, ui);
const address = await app.listen({ host: '127.0.0.1', port });
console.log(`Archive CMS · ${address}`);
