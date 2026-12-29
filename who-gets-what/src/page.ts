// Makes the one file for Odette's computer: no network, no installation. node src/page.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../tools/demo.ts';

const root = join(import.meta.dirname, '..');
const PRINT = `#print { display: none } @media print { @page { margin: 13mm 15mm 15mm; @bottom-right { content: "Side " counter(page) " of " counter(pages); font: 11pt sans-serif } } body { background: #fff } main { display: none } #print { display: block; color: #000; line-height: 1.3; --ink: #000; --mute: #222; --grid: #bbb; --surface: #fff }
#print .wg-paper { border: 0; padding: 0; font-size: 15pt } #print .wg-paper + .wg-paper { break-before: page } #print .wg-paper > thead > tr > th, #print .wg-paper > tbody > tr > td { padding: 0; border: 0 } #print header { font-weight: 700; border-bottom: 1px solid #000; margin-bottom: 6pt; padding-bottom: 3pt }
#print tr tr, #print h5, #print .wg-note, #print .wg-reading, #print .wg-sign { break-inside: avoid } #print h5, #print tr tr { break-after: avoid } #print tr[data-op="="] { break-after: auto }
#print .wg-rows td, #print .wg-rows th { padding: 2.5pt 0 } #print .wg-days td { padding: 2pt 0 2pt 7pt } #print .wg-days td:first-child { padding-left: 0 } #print h4 { font-size: 22pt; margin: 6pt 0 0 } #print h5 { font-size: 16pt; margin: 12pt 0 2pt } #print small, #print .wg-note, #print .wg-days table, #print header { font-size: 13pt } #print p { margin-bottom: 4pt; max-width: none } #print .wg-days { margin: 4pt 0 6pt } }`;

/** The whole page as one text. */
export async function page(): Promise<string> {
  const files = await bundle(root), modules = [...files].filter(([name]) => name.endsWith('.js'));
  // Every module becomes a text inside the page. They find each other by name, so nothing has to be loaded.
  const imports = Object.fromEntries(modules.map(([name, text]) => [name.slice(0, -3), `data:text/javascript;base64,${Buffer.from(text.replace(/from '\.\/([^']+)\.js'/g, "from '$1'")).toString('base64')}`]));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pellwick Mill Fund I: who gets what</title><link rel="icon" href="data:,">
<style>${files.get('page.css')}${files.get('demo.css')}${PRINT}</style><script type="importmap">${JSON.stringify({ imports })}</script></head>
<body><main><h1>Who gets what</h1><div data-demo="who-gets-what" data-live></div></main><div id="print" class="wg"></div><script type="module">import 'demo';</script></body></html>
`;
}
if (import.meta.main) {
  const text = await page(), file = join(root, 'dist', 'who-gets-what.html'); mkdirSync(join(root, 'dist'), { recursive: true }); writeFileSync(file, text);
  console.log(`${file}\n${Math.round(text.length / 1024)} KB. It opens with a double click.`);
}
