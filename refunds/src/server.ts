// npm start: the desk on http://localhost:4310, with its data in refunds.db next to this folder.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { App, METHODS } from './app.ts';
import { DeskError } from './ask.ts';
import { madeUpOrders, PEOPLE } from './orders.ts';
import { SqliteStore } from './sqlite.ts';
import { bundle } from '../../tools/demo.ts';

const PORT = Number(process.env['PORT'] ?? 4310);
const root = join(import.meta.dirname, '..');
const store = new SqliteStore(process.env['DB'] ?? join(root, 'refunds.db'));
if (!store.orders().length) for (const o of madeUpOrders(new Date().toISOString().slice(0, 10))) store.addOrder(o);

const app = new App(store, PEOPLE);
app.desk.recover();
setInterval(() => { app.sweep().catch(e => console.error(e)); }, 60_000).unref();

const compare = async () => { for (const d of await app.compare()) console.log(`COMPARE ${d.order}: ${d.text}`); };
setInterval(() => { compare().catch(e => console.error(e)); }, 24 * 3600_000).unref();

const site = await bundle(root);
const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css' };

const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://x').pathname;
  const send = (code: number, type: string, body: string | Buffer) => { res.writeHead(code, { 'content-type': type }).end(body); };
  try {
    if (req.method === 'POST' && path.startsWith('/api/')) {
      const method = path.slice(5) as (typeof METHODS)[number];
      if (!METHODS.includes(method)) return send(404, 'application/json', '{"error":"no such method"}');
      // A page on another website can make a browser send plain text here, but not JSON.
      if (req.headers['content-type'] !== 'application/json') return send(415, 'application/json', '{"error":"JSON only"}');
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 20_000) return send(413, 'application/json', '{"error":"too long"}'); }
      let args: unknown;
      try { args = JSON.parse(raw); } catch { args = null; }
      if (!Array.isArray(args)) return send(400, 'application/json', '{"error":"This request cannot be read."}');
      const out = await (app[method] as (...a: unknown[]) => Promise<unknown>).apply(app, args);
      return send(200, 'application/json', JSON.stringify(out ?? null));
    }
    const file = path === '/' ? 'index.html' : path.slice(1);
    const body = site.get(file) ?? (/^[\w.-]+$/.test(file) ? await readFile(join(root, 'demo', file)).catch(() => null) : null);
    if (!body) return send(404, 'text/plain', 'not found');
    send(200, TYPES[file.split('.').at(-1)!] ?? 'application/octet-stream', body);
  } catch (e) {
    const known = e instanceof DeskError;
    if (!known) console.error(e);
    send(known ? 409 : 500, 'application/json', JSON.stringify({ error: known ? e.message : 'Something went wrong at the desk.' }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`The refund desk is open: http://localhost:${(server.address() as { port: number }).port}`));
