// Puts the conversation, the marks and the opened exam where the browser can load them.
//   npm run pack
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { words, type Message } from './types.ts';

const read = (root: string, ...p: string[]) => readFileSync(join(root, ...p), 'utf8');

export function pack(root: string): string {
  const messages = JSON.parse(read(root, 'data', 'conversation.json')) as Message[], marks = ['a', 'b'].map(x => JSON.parse(read(root, 'data', `marks-${x}.json`)) as unknown);
  const replies = JSON.parse(read(root, 'data', 'replies.json')) as unknown;
  return `// Made by "npm run pack" from the files in data/. Do not edit.\nexport const DATA = ${JSON.stringify({ replies, words: messages.reduce((n, m) => n + words(m.text), 0), messages, marks })};\n`;
}
export function packSeal(root: string): string {
  const seal = JSON.parse(read(root, 'data', 'seal.json')) as { exam_sha256: string; sealed_at: string }, open = existsSync(join(root, 'sealed', 'exam.json')), sat = existsSync(join(root, 'sealed', 'answers.json'));
  return `// Made by "npm run pack". Until the seal is opened there is only its fingerprint.\nexport const SEAL: { sha256: string; sealedAt: string; text: string | null; answers: { from: string; words: number; answers: { id: number; answer: string; grade: string; why?: string }[] }[] } = ${JSON.stringify({ sha256: seal.exam_sha256, sealedAt: seal.sealed_at, text: open ? read(root, 'sealed', 'exam.json') : null, answers: sat ? JSON.parse(read(root, 'sealed', 'answers.json')) : [] })};\n`;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '..');
  writeFileSync(join(root, 'demo', 'data.ts'), pack(root));
  writeFileSync(join(root, 'demo', 'seal.ts'), packSeal(root));
  console.log(`demo/data.ts: ${Math.round(pack(root).length / 1024)} KB`);
}
