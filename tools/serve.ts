// Shows the screen of a case that needs no server of its own: node tools/serve.ts <case>
import { createServer } from 'node:http';
import { join } from 'node:path';
import { bundle } from './demo.ts';

const name = process.argv[2];
if (!name) { console.error('usage: node tools/serve.ts <case>'); process.exit(1); }
const files = await bundle(join(import.meta.dirname, '..', name));
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css' };
const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://x').pathname, file = path === '/' ? 'index.html' : path.slice(1), body = files.get(file);
  if (body === undefined) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[file.split('.').at(-1)!] ?? 'text/plain' }).end(body);
}).listen(Number(process.env['PORT'] ?? 4320), '127.0.0.1', () => console.log(`\nThe screen is open: http://localhost:${(server.address() as { port: number }).port}`));
