// Makes the one file for Odette's computer: no network, no installation. node src/page.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../tools/demo.ts';

const root = join(import.meta.dirname, '..'), files = await bundle(root), modules = [...files].filter(([name]) => name.endsWith('.js'));
// Every module becomes a text inside the page. They find each other by name, so nothing has to be loaded.
const imports = Object.fromEntries(modules.map(([name, text]) => [name.slice(0, -3), `data:text/javascript;base64,${Buffer.from(text.replace(/from '\.\/([^']+)\.js'/g, "from '$1'")).toString('base64')}`]));
const print = `#print { display: none } @media print { @page { margin: 14mm 16mm } body { background: #fff } main { display: none } #print { display: block; color: #000; line-height: 1.3; --ink: #000; --mute: #222; --grid: #bbb; --surface: #fff }
#print .wg-paper { border: 0; padding: 0; break-after: page; font-size: 13.5pt } #print tr, #print h5, #print .wg-note { break-inside: avoid; break-after: avoid } #print tr[data-op="="], #print .wg-note { break-after: auto }
#print td, #print th { padding: 2.5pt 0 } #print .wg-days td { padding: 2pt 0 2pt 8pt } #print .wg-days td:first-child { padding-left: 0 } #print h4 { font-size: 21pt; margin: 6pt 0 0 } #print h5 { font-size: 14.5pt; margin: 12pt 0 2pt } #print small, #print .wg-note, #print .wg-days table, #print header { font-size: 12pt } #print p { margin-bottom: 4pt } #print .wg-days { margin: 4pt 0 6pt } }`;
const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pellwick Mill Fund I: who gets what</title><link rel="icon" href="data:,">
<style>${files.get('page.css')}${files.get('demo.css')}${print}</style><script type="importmap">${JSON.stringify({ imports })}</script></head>
<body><main><h1>Who gets what</h1><div data-demo="who-gets-what" data-live></div></main><div id="print" class="wg"></div><script type="module">import 'demo';</script></body></html>
`;
mkdirSync(join(root, 'dist'), { recursive: true }); const file = join(root, 'dist', 'who-gets-what.html'); writeFileSync(file, page); console.log(`${file}\n${Math.round(page.length / 1024)} KB. It opens with a double click.`);
