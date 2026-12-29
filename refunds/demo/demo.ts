// The screen. On the website it runs the whole desk in the browser tab; with `npm start` it talks to the server.
import { App, METHODS, type Api, type Company, type Money, type OrderView } from '../src/app.ts';
import { StandIn, type Mode } from '../src/payments.ts';
import { MemoryStore } from '../src/store.ts';
import { madeUpOrders, PEOPLE } from '../src/orders.ts';
import { euro, nice, type Ask, type Harm, type Leg } from '../src/types.ts';
import type { Difference, Person, Preview, Settlement } from '../src/desk.ts';

type Child = Node | string | null | false;
function h(tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') el.addEventListener(k, v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false) el.setAttribute(k, v);
  }
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
}

const STORY: Record<string, { label: string; ask: Pick<Ask, 'neverCame' | 'harms'> }> = {
  '4101': { label: 'Two ferns, one died', ask: { neverCame: false, harms: { '4101-1': 'died' } } },
  '4102': { label: 'Paid by card and voucher', ask: { neverCame: false, harms: { '4102-1': 'died' } } },
  '4103': { label: 'Never arrived', ask: { neverCame: true, harms: {} } },
  '4104': { label: 'Held back for frost', ask: { neverCame: false, harms: { '4104-1': 'sad' } } },
  '4105': { label: 'Not lost yet', ask: { neverCame: true, harms: {} } },
};
const MODES: [Mode, string, string][] = [
  ['up', 'It works', 'The money leaves and the answer comes back.'],
  ['lost', 'It loses the answer', 'The money leaves, but the desk never hears about it.'],
  ['down', 'It is down', 'Nothing gets through in either direction.'],
  ['refuse', 'It says no', 'The card is closed. No money leaves.'],
];
const HARMS: [Harm, string][] = [['died', 'Died'], ['broken', 'Broken'], ['sad', 'Looks sad']];
const STATE: Record<Leg['state'], string> = {
  held: 'waiting for a yes', ready: 'not sent yet', sending: 'on its way', checking: 'checking', paid: 'paid', person: 'needs a person', dropped: 'declined',
};

function localApi(): Api {
  const store = new MemoryStore();
  for (const o of madeUpOrders(new Date().toISOString().slice(0, 10))) store.addOrder(o);
  return new App(store, PEOPLE);
}
function remoteApi(base: string): Api {
  const call = (m: string) => async (...args: unknown[]) => {
    const r = await fetch(base + m, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args) });
    const out = await r.json() as { error?: string };
    if (!r.ok) throw new Error(out.error);
    return out;
  };
  return Object.fromEntries(METHODS.map(m => [m, call(m)])) as unknown as Api;
}

export async function mount(root: HTMLElement, api: Api): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const people = await api.people();
  let orders = await api.find(''), query = '', me: Person = people[0]!;
  let id = orders[0]!.id, ask: Ask, view: OrderView, preview: Preview | null = null, company: Company, money: Money;
  let said = '', busy = false, pressed = false, compared: Difference[] | null = null;

  // The old way: every press is a new payment, and an error means "it has not gone, do it again".
  const paidIn = new Map(orders.map(o => [o.id, o.card]));
  const old = new StandIn(Date.now, o => paidIn.get(o) ?? 0);
  const oldPress = async (cents: number) => { old.mode = company.mode; await old.refund({ key: null, order: id, cents }).catch(() => {}); };
  const oldSent = () => old.truth.filter(p => p.order === id).reduce((n, p) => n + p.cents, 0);

  const newAsk = (): Ask => ({
    request: crypto.randomUUID(), order: id, by: me.name, reported: today, second: false,
    ...structuredClone(STORY[id]?.ask ?? { neverCame: false, harms: {} }),
  });

  const wire = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  wire.setAttribute('viewBox', '0 0 120 200');
  wire.setAttribute('aria-hidden', 'true');
  wire.classList.add('rd-wire');
  wire.innerHTML = '<path class="out" d="M0 70 C40 70 30 40 60 40 S80 70 120 70"/><path class="back" d="M120 130 C80 130 90 160 60 160 S40 130 0 130"/>'
    + '<g class="cut"><path d="M50 150 L70 170 M70 150 L50 170"/></g><g class="stop"><path d="M110 60 V80 M110 120 V140"/></g>'
    + '<circle class="coin" r="7" cx="0" cy="70"/>';
  const coin = wire.querySelector<SVGCircleElement>('.coin')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fly = (path: 'out' | 'back', upTo = 1) => new Promise<void>(done => {
    const p = wire.querySelector<SVGPathElement>('.' + path)!, len = p.getTotalLength(), t0 = performance.now();
    if (still || !wire.getClientRects().length) return done();
    coin.classList.add('on');
    coin.classList.toggle('answer', path === 'back');
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 420), at = p.getPointAtLength(len * k * upTo);
      coin.setAttribute('cx', String(at.x)); coin.setAttribute('cy', String(at.y));
      if (k < 1) requestAnimationFrame(step); else { coin.classList.remove('on'); done(); }
    };
    requestAnimationFrame(step);
  });
  const travel = async (mode: Mode) => {
    await fly('out', mode === 'down' ? .85 : 1);
    if (mode !== 'down') await fly('back', mode === 'lost' ? .5 : 1);
  };

  const search = h('input', { type: 'search', placeholder: 'Name, email or number', 'data-k': 'search', input: e => { query = (e.target as HTMLInputElement).value; void api.find(query).then(list => { orders = list; renderTabs(); }); } });
  const who = h('select', { 'data-k': 'who', change: e => { me = people[(e.target as HTMLSelectElement).selectedIndex]!; ask.by = me.name; said = ''; void load(); } }, ...people.map(p => h('option', {}, p.name)));
  const top = h('div', { class: 'rd-top' }, h('label', {}, h('span', {}, 'Find an order'), search), h('label', {}, h('span', {}, 'You are'), who));
  const tabs = h('div', { class: 'rd-tabs', role: 'group', 'aria-label': 'Made-up orders' });
  const desk = h('section', { class: 'rd-desk', 'aria-label': 'The refund desk' });
  const bank = h('section', { class: 'rd-bank', 'aria-label': 'The payment company' });
  const foot = h('div', { class: 'rd-foot' });
  root.replaceChildren(top, tabs, h('div', { class: 'rd-grid' }, desk, wire, bank), foot);
  root.classList.add('rd');

  const act = async (work: () => Promise<string | void>) => {
    if (busy) return;
    busy = true;
    try { said = (await work()) || ''; } catch (e) { said = (e as Error).message; }
    busy = false;
    await load();
  };
  /** The form changed, so the next press is a new request. */
  const changed = () => { ask.request = crypto.randomUUID(); pressed = false; said = ''; void load(); };

  const send = (request: string, by: string) => act(async () => {
    const amount = preview?.card ?? 0;
    const mode = company.mode;
    const out = await api.refund({ ...ask, request, by });
    await oldPress(amount);
    const first = !pressed;
    pressed = true;
    if (first && out.refund?.status === 'going') { await travel(mode); return ''; }
    if (out.repeated) return 'Same request as before, so the desk sent nothing new.';
    if (!out.refund) return `${by} was told: ${out.preview.lines.map(l => l.verdict.why).join(' ')}`;
    return '';
  });

  const open = (order: string) => { id = order; ask = newAsk(); pressed = false; said = ''; void load(); };

  function renderTabs() {
    if (!orders.length) return tabs.replaceChildren(h('p', {}, `No order matches "${query}". Try a name, an email or an order number.`));
    tabs.replaceChildren(...orders.map(o => h('button', {
      type: 'button', 'aria-pressed': String(o.id === id), 'data-k': 'tab' + o.id,
      click: () => open(o.id),
    }, h('b', {}, STORY[o.id]?.label ?? o.id), h('span', {}, `${o.customer}, ${o.id}`))));
  }

  function renderDesk() {
    const o = view.order, p = view.parcel, live = view.refunds.at(-1);
    const where = p.state === 'arrived' ? `Arrived ${p.late ? 'late' : 'on time'} on ${nice(p.on)}, promised for ${nice(o.promised)}${o.frostFrom ? `, held back for frost from ${nice(o.frostFrom)} to ${nice(o.frostTo!)}` : ''}.`
      : p.state === 'lost' ? `Promised for ${nice(o.promised)}. No movement since ${nice(p.since)}.` : p.state === 'unread' ? `Promised for ${nice(o.promised)}. Tracking was last read on ${nice(p.checked)}.` : `Promised for ${nice(o.promised)}. Still moving.`;
    const locked = view.refunds.some(r => r.status !== 'declined');
    const answer = h('div', { class: 'rd-answer', role: 'status', 'data-head': view.answer.head },
      h('p', { class: 'rd-q' }, 'Have they had their money?'), h('strong', {}, view.answer.head), h('p', {}, view.answer.text));

    const lines = o.units.filter(u => u.kind !== 'fee').map(u => {
      const v = preview?.lines.find(l => l.unit === u.id)?.verdict;
      const choices = HARMS.filter(([x]) => u.kind === 'plant' || x === 'broken');
      return h('fieldset', { class: 'rd-item', disabled: locked && !!view.taken[u.id] },
        h('legend', {}, h('span', {}, u.name), h('span', {}, euro(u.cents))),
        ask.neverCame ? null : h('div', { class: 'rd-pick' }, ...[['', 'Fine'] as const, ...choices].map(([x, label]) => h('label', {},
          Object.assign(h('input', {
            type: 'radio', name: `${o.id}-${u.id}`, value: x, 'data-k': u.id + x,
            change: () => { if (x) ask.harms[u.id] = x; else delete ask.harms[u.id]; ask.second = false; changed(); },
          }), { checked: (ask.harms[u.id] ?? '') === x }), h('span', {}, label)))),
        v ? h('p', { class: 'rd-why', 'data-what': v.what }, v.what === 'pay' ? 'Pay. ' : v.what === 'wait' ? 'Wait. ' : v.what === 'ask' ? '' : 'No. ', v.why) : null,
        v?.what === 'ask' ? h('button', { type: 'button', 'data-k': 'second', click: () => { ask.second = true; changed(); } }, 'Yes, it is a second one') : null);
    });
    const never = view.parcel.state === 'arrived' ? null : h('label', { class: 'rd-never' },
      Object.assign(h('input', { type: 'checkbox', 'data-k': 'never', disabled: locked, change: (e: Event) => { ask.neverCame = (e.target as HTMLInputElement).checked; changed(); } }), { checked: ask.neverCame }),
      h('span', {}, 'The customer says it never came'));
    const wrote = h('label', { class: 'rd-day' }, h('span', {}, 'The customer wrote on'), Object.assign(
      h('input', { type: 'date', max: today, 'data-k': 'day', change: e => { const v = (e.target as HTMLInputElement).value; if (v) { ask.reported = v; changed(); } } }), { value: ask.reported }));

    const parts = preview ? [preview.card && `${euro(preview.card)} card`, preview.voucher && `${euro(preview.voucher)} voucher`].filter(Boolean).join(', ') : '';
    const buttons = h('div', { class: 'rd-do' });
    if (!pressed) {
      buttons.append(h('button', { type: 'button', class: 'rd-main', 'data-k': 'go', disabled: !preview?.cents, click: () => void send(ask.request, me.name) },
        preview?.cents ? `Refund ${euro(preview.cents)}` : 'Nothing to refund'),
        h('small', {}, preview?.cents ? parts + (preview.needsYes ? '. More than €60 on this order, so it needs a yes.' : '') : ''));
    } else {
      buttons.append(
        h('button', { type: 'button', class: 'rd-main', 'data-k': 'go', click: () => void send(ask.request, me.name) }, 'Press refund again'),
        h('button', { type: 'button', 'data-k': 'colleague', click: () => void send(crypto.randomUUID(), people.find(p => p !== me && !p.maySayYes)!.name) }, 'A colleague refunds it too'));
    }
    const deciders = people.filter(p => p.maySayYes && !(live?.status === 'waiting' && p.name === live.by));
    const mayDecide = deciders.includes(me);
    const stuck = view.legs.find(l => l.state === 'person');
    if ((live?.status === 'waiting' || stuck) && !mayDecide) buttons.append(h('p', { class: 'rd-hint' }, `${deciders.map(p => p.name).join(' or ')} has to decide. Change the name at the top to go on.`));
    else if (live?.status === 'waiting') buttons.append(
      h('button', { type: 'button', 'data-k': 'yes', click: () => void act(async () => { const m = company.mode; await api.approve(live.id, me.name); await travel(m); }) }, 'Say yes'),
      h('button', { type: 'button', 'data-k': 'no', click: () => void act(async () => { await api.decline(live.id, me.name); ask = newAsk(); pressed = false; }) }, 'Say no'));
    else if (stuck) {
      const settle = (how: Settlement) => () => void act(async () => { const m = company.mode; await api.settle(stuck.id, me.name, how); if (how === 'again') await travel(m); });
      const strange = view.outside ?? [];
      buttons.append(...strange.map(p => h('button', { type: 'button', 'data-k': 'was' + p.id, click: settle({ payment: p.id }) }, `${p.id} was for this`)),
        h('button', { type: 'button', 'data-k': 'again', click: settle('again') }, strange.length ? 'It was for something else, send ours' : 'Try again'),
        strange.length ? '' : h('button', { type: 'button', 'data-k': 'other', click: settle('another-way') }, 'I paid it another way'));
    }

    desk.replaceChildren(
      h('h3', {}, 'The refund desk'), h('p', { class: 'rd-where' }, where), answer, wrote, never ?? '', ...lines, buttons,
      // on a phone the answer is far above the button, so it is said here, too. Whoever listens to the page has heard it already
      said || !pressed ? h('p', { class: 'rd-said', role: 'status' }, said) : h('p', { class: 'rd-said', 'aria-hidden': 'true' }, `Have they had their money? ${view.answer.head}${/[.?!]$/.test(view.answer.head) ? '' : '.'} ${view.answer.text}`));
  }

  function renderBank() {
    const mode = MODES.find(m => m[0] === company.mode)!;
    wire.dataset['mode'] = company.mode;
    bank.replaceChildren(
      h('h3', {}, 'The payment company'),
      h('fieldset', { class: 'rd-modes' }, h('legend', {}, 'Break it yourself'), ...MODES.map(([m, label]) => h('label', {},
        Object.assign(h('input', { type: 'radio', name: 'mode', value: m, 'data-k': 'mode' + m, change: () => void act(() => api.setMode(m)) }), { checked: m === company.mode }),
        h('span', {}, label)))),
      h('p', { class: 'rd-note' }, mode[2]),
      h('p', { class: 'rd-listname' }, 'What really left, for this order'),
      company.list.length
        ? h('ul', { class: 'rd-list' }, ...company.list.map(p => h('li', {}, h('span', {}, p.key ? `Payment ${p.id}` : `${p.id}, made on its own page`), h('b', {}, euro(p.cents)))))
        : h('p', { class: 'rd-none' }, 'Nothing.'),
      h('button', { type: 'button', class: 'rd-quiet', 'data-k': 'outside', disabled: pressed, click: () => void act(async () => {
        await api.outside(id, 1900);
      }) }, 'Refund €19.00 on its own page, past the desk'));
  }

  function renderFoot() {
    const oldWay = oldSent(), ourSent = company.list.filter(p => p.key).reduce((n, p) => n + p.cents, 0);
    foot.replaceChildren(
      h('div', { class: 'rd-sum' }, h('span', {}, 'This desk sent'), h('b', {}, euro(ourSent)), h('small', {}, 'to the card')),
      h('div', { class: 'rd-sum', 'data-bad': String(oldWay > ourSent) }, h('span', {}, 'By hand, same clicks'), h('b', {}, euro(oldWay)), h('small', {}, 'to the card')),
      h('button', { type: 'button', 'data-k': 'skip', click: () => void act(async () => { await api.skip(15); }) }, 'Let 15 minutes pass'),
      h('div', { class: 'rd-open' },
        h('p', { class: 'rd-listname' }, `Paid out this week: ${euro(money.paidOut)}. Still open: ${money.open.length || 'nothing'}`),
        h('ul', {}, ...money.open.map(o => h('li', {}, h('button', { type: 'button', class: 'rd-link', 'data-k': 'open' + o.order, click: () => open(o.order) }, `${o.customer}, ${euro(o.cents)}`), h('span', {}, STATE[o.state])))),
        h('button', { type: 'button', class: 'rd-quiet', 'data-k': 'compare', click: () => void act(async () => { compared = await api.compare(); }) }, 'Compare every order with the payment company'),
        compared && h('ul', { role: 'status' }, ...(compared.length ? compared.map(d => h('li', {}, `${d.order}: ${d.text}`)) : [h('li', {}, 'Everything matches.')]))),
      h('details', {}, h('summary', { 'data-k': 'log' }, `Journal of this order (${view.journal.length})`),
        h('ol', {}, ...view.journal.map(j => h('li', {}, h('time', {}, new Date(j.at).toISOString().slice(11, 16)), ` ${j.who} ${j.text}`)))));
  }

  async function load() {
    const k = (document.activeElement as HTMLElement | null)?.dataset?.['k'], open = foot.querySelector('details')?.open;
    [view, company, money] = await Promise.all([api.view(id), api.company(id), api.money()]);
    preview = pressed ? preview : await api.preview(ask);
    renderTabs(); renderDesk(); renderBank(); renderFoot();
    const d = foot.querySelector('details'); if (d && open) d.open = true;
    if (k && !root.contains(document.activeElement)) root.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  }
  ask = newAsk();
  await load();
}

for (const el of document.querySelectorAll<HTMLElement>('[data-demo="refunds"]')) {
  void mount(el, el.dataset['api'] ? remoteApi(el.dataset['api']) : localApi());
}
