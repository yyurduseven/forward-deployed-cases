// Turns <case>/demo into plain files a browser can load. Node removes the types; there is no bundler.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join, relative, sep } from 'node:path';

/** Follows the imports from demo/demo.ts, so only what the browser needs is included. */
export async function bundle(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  /** All files end up in one folder. A case that keeps the code it inherited has two files of each name, so the old ones get a prefix. */
  const flat = (dir: string, file: string) => (relative(root, dir).split(sep)[0] === 'before' ? 'before-' : '') + file.replace(/\.ts$/, '.js');
  const walk = (dir: string, file: string) => {
    const name = flat(dir, file);
    if (out.has(name)) return;
    const source = readFileSync(join(dir, file), 'utf8');
    if (/from 'node:/.test(source)) throw new Error(`${file} cannot run in a browser`);
    out.set(name, '');
    const js = stripTypeScriptTypes(source).replace(/from '(\.[^']+)\.ts'/g, (_, path: string) => {
      const target = path.split('/').at(-1)! + '.ts', folder = join(dir, path, '..');
      walk(folder, target);
      return `from './${flat(folder, target)}'`;
    });
    out.set(name, js.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n'));
  };
  walk(join(root, 'demo'), 'demo.ts');
  for (const f of readdirSync(join(root, 'demo'))) if (/\.(css|html)$/.test(f)) out.set(f, readFileSync(join(root, 'demo', f), 'utf8'));
  return out;
}

if (import.meta.main) {
  const name = process.argv[2];
  if (!name) { console.error('usage: node tools/demo.ts <case>'); process.exit(1); }
  const root = join(import.meta.dirname, '..', name), dist = join(root, 'dist');
  mkdirSync(dist, { recursive: true });
  const files = await bundle(root);
  for (const [file, text] of files) writeFileSync(join(dist, file), text);
  console.log(`${name}/dist: ${files.size} files, ${Math.round([...files.values()].reduce((n, t) => n + t.length, 0) / 1024)} KB`);
}
