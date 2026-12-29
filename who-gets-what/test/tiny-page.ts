// Just enough of a browser to press the buttons of demo.ts in a test. No library: it knows only what that file uses.

export class Leaf { text: string; constructor(text: string) { this.text = text; } get textContent(): string { return this.text; } }
type Kid = El | Leaf;
export class El {
  readonly tag: string; kids: Kid[] = []; attrs: Record<string, string> = {}; style: Record<string, string> = {}; hidden = false; #value: string | null = null; #checked: boolean | null = null;
  readonly #listens: [string, (e: { target: El }) => void][] = [];
  readonly dataset: Record<string, string | undefined>;
  constructor(tag: string) { this.tag = tag; const { attrs } = this; this.dataset = new Proxy({}, { get: (_, k) => attrs[`data-${String(k)}`], set: (_, k, v) => { attrs[`data-${String(k)}`] = String(v); return true; }, deleteProperty: (_, k) => { delete attrs[`data-${String(k)}`]; return true; } }); }
  setAttribute(k: string, v: string): void { this.attrs[k] = v; }
  addEventListener(k: string, f: (e: { target: El }) => void): void { this.#listens.push([k, f]); }
  append(...kids: (Kid | string)[]): void { this.kids.push(...kids.map(k => (typeof k === 'string' ? new Leaf(k) : k))); }
  replaceChildren(...kids: (Kid | string)[]): void { this.kids = []; this.append(...kids); }
  get textContent(): string { return this.kids.map(k => k.textContent).join(''); }
  set textContent(text: string) { this.kids = [new Leaf(text)]; }
  get value(): string { return this.#value ?? this.attrs['value'] ?? ''; } set value(v: string) { this.#value = v; }
  get checked(): boolean { return this.#checked ?? 'checked' in this.attrs; } set checked(v: boolean) { this.#checked = v; }
  get disabled(): boolean { return 'disabled' in this.attrs; }
  focus(): void { screen.focus = this; } scrollIntoView(): void {} getBoundingClientRect(): { top: number } { return { top: 0 }; }
  click(): void { this.fire('click'); }
  fire(what: string): void { if (!this.disabled) for (const [k, f] of [...this.#listens]) if (k === what) f({ target: this }); }
  all(yes: (e: El) => boolean): El[] { return this.kids.flatMap(k => (k instanceof El ? [...(yes(k) ? [k] : []), ...k.all(yes)] : [])); }
  querySelector(css: string): El | null { const key = /^\[data-k="([^"]+)"\]$/.exec(css)![1]; return this.all(e => e.attrs['data-k'] === key)[0] ?? null; }
}
export const screen: { focus: El | null; out: El; printed: string[]; saved: string[]; listens: [string, () => void][] } = { focus: null, out: new El('div'), printed: [], saved: [], listens: [] };
/** Puts the few names that demo.ts asks for in their place. */
export function turnOn(): void {
  const tell = (what: string): void => { for (const [k, f] of screen.listens) if (k === what) f(); };
  /** Prints like a browser: with the button, and also with the keyboard. */ const print = (): void => { tell('beforeprint'); screen.printed.push(screen.out.textContent); sheets.push([...screen.out.kids] as El[]); tell('afterprint'); };
  Object.assign(globalThis, {
    document: { createElement: (tag: string) => new El(tag), getElementById: () => screen.out, querySelectorAll: () => [], get activeElement() { return screen.focus; } },
    window: { innerHeight: 800, print, addEventListener: (k: string, f: () => void) => screen.listens.push([k, f]) },
  });
  URL.createObjectURL = (b): string => { void (b as Blob).text().then(t => screen.saved.push(t)); return 'blob:'; };
}
/** What was on paper, sheet by sheet, for each time somebody printed. */
export const sheets: El[][] = [];
