// Generator for the case "falling number". Deterministic: same seed, same files.
// Usage: node make.ts <output folder>
// Runs on Node 26 without dependencies. Everything in the output is invented.
//
// The visible files go to the output folder. A short table with the true effect
// of every event (computed by switching one event off and keeping every random
// draw the same) is printed to stdout and written nowhere.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SEED = 'falling-number/2026-11';

// ---------- random numbers ----------
// Every draw has a name, so switching one event off does not move any other draw.
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
function u(...name: (string | number)[]): number {
  const text = SEED + '|' + name.join('|');
  return (hash32(text) + hash32(text + '#') / 4294967296) / 4294967296;
}
function between(lo: number, hi: number, ...name: (string | number)[]): number {
  return lo + Math.floor(u(...name) * (hi - lo + 1));
}
function normal(...name: (string | number)[]): number {
  const a = Math.max(u(...name, 'n1'), 1e-9);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * u(...name, 'n2'));
}
function pick<T>(weights: [T, number][], ...name: (string | number)[]): T {
  const total = weights.reduce((s, w) => s + w[1], 0);
  let x = u(...name) * total;
  for (const [value, w] of weights) {
    x -= w;
    if (x < 0) return value;
  }
  return weights[weights.length - 1][0];
}
const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

// ---------- time ----------
// Local time is kept as "milliseconds as if local were UTC".
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const START = Date.UTC(2026, 9, 12); // Monday 12 October 2026
const DAYS = 35;
const CLOCKS_BACK = Date.UTC(2026, 9, 25, 3);
const toUtc = (local: number) => local - (local < CLOCKS_BACK ? 2 : 1) * HOUR;
const pad = (n: number) => String(n).padStart(2, '0');
function stamp(t: number, utc = false): string {
  const d = new Date(t);
  const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  return utc ? `${day}T${time}Z` : `${day} ${time}`;
}
const local = (month: number, day: number, hour = 0, minute = 0) =>
  Date.UTC(2026, month - 1, day, hour, minute);

// ---------- events ----------
type Switches = {
  orderLines: boolean; // the order service adds fields to every order line
  refundLimit: boolean; // the automatic refund limit goes down
  trackingIncident: boolean;
  courierDelay: boolean;
  campaign: boolean;
  dutch: boolean;
};
const REAL: Switches = {
  orderLines: true,
  refundLimit: true,
  trackingIncident: true,
  courierDelay: true,
  campaign: true,
  dutch: true,
};
const ORDER_LINES_AT = local(11, 8, 19, 5);
const REFUND_LIMIT_AT = local(11, 10, 0);
const INCIDENT: [number, number] = [local(11, 11, 13, 10), local(11, 11, 16, 40)];
const DELAY: [number, number] = [local(11, 6), local(11, 13)];
const CAMPAIGN_AT = local(11, 9);
const DUTCH_AT = local(11, 2);
const MESSENGER_CLOCK: [number, number] = [CLOCKS_BACK, local(11, 3, 11)];
const LOG_GAP: [number, number] = [local(10, 21, 1), local(10, 21, 7)];
const EXTRACT_AT = local(11, 16, 6);

// The agent only receives the first MAX_CHARS characters of a tool's answer.
// This limit is the same in all five weeks. Orders are listed oldest first.
const MAX_CHARS = 8000;

type Channel = 'app' | 'web' | 'messenger';
function release(t: number, channel: Channel): string {
  if (t < local(10, 13, 10)) return '3.5';
  if (t < local(10, 20, 10)) return '3.6';
  const newOne = { app: local(11, 9, 10), web: local(11, 11, 10), messenger: local(11, 13, 10) };
  return t < newOne[channel] ? '3.7' : '3.8';
}

// ---------- one conversation ----------
type Topic =
  | 'order_status' | 'delivery_change' | 'missing_or_damaged' | 'refund'
  | 'subscription_change' | 'product_question' | 'payment_problem' | 'account_login';
type Customer = 'new' | 'returning' | 'subscriber';
type Reason =
  | 'customer_asked' | 'no_answer_found' | 'complaint' | 'policy_limit'
  | 'tool_failed' | 'identity_check';
type Call = { at: number; tool: string; status: string; latency: number; chars: number };
type Conversation = {
  key: string;
  id: string;
  t: number; // true local start
  day: number;
  channel: Channel;
  language: string;
  region: string;
  topic: Topic;
  customer: Customer;
  release: string;
  amount: number;
  limit: number;
  orders: number;
  hidden: number; // orders the agent cannot see completely
  interval: number; // days between two orders
  cut: boolean;
  byNumber: boolean;
  handedOver: boolean;
  reason: Reason | '';
  messages: number;
  minutes: number;
  cameBack: boolean;
  backAfterHours: number;
  rating: string;
  calls: Call[];
};

const BASE: Record<Topic, number> = {
  order_status: 0.805,
  delivery_change: 0.765,
  missing_or_damaged: 0.735,
  refund: 0.715,
  subscription_change: 0.765,
  product_question: 0.8,
  payment_problem: 0.575,
  account_login: 0.665,
};
// How often a conversation that would have been solved is still solved
// when the newest orders are missing from what the agent sees.
const KEEP: Record<Topic, number> = {
  order_status: 0.33,
  delivery_change: 0.33,
  missing_or_damaged: 0.4,
  refund: 0.45,
  subscription_change: 0.75,
  product_question: 1,
  payment_problem: 0.75,
  account_login: 1,
};
const USES_ORDERS: Record<Topic, number> = {
  order_status: 0.97,
  delivery_change: 0.95,
  missing_or_damaged: 0.96,
  refund: 0.93,
  subscription_change: 0.16,
  product_question: 0.02,
  payment_problem: 0.34,
  account_login: 0.01,
};

function build(key: string, t: number, on: Switches): Conversation {
  const day = Math.floor((t - START) / DAY);
  const week = Math.floor(day / 7);
  const weekend = day % 7 >= 5;
  const inCampaign = on.campaign && t >= CAMPAIGN_AT;

  const channel = pick<Channel>([['app', 40], ['web', 42], ['messenger', 18]], key, 'channel');
  const language = pick<string>(
    [['en', 62], ['de', 20], ['fr', 14], ['nl', on.dutch && t >= DUTCH_AT ? 4.5 : 0]],
    key, 'language',
  );
  const region = pick<string>([['north', 24], ['south', 31], ['east', 22], ['west', 23]], key, 'region');
  const mix: Record<Channel, [number, number, number]> = {
    app: [9, 24, 67],
    web: [21, 33, 46],
    messenger: [17, 36, 47],
  };
  const [n, r, s] = mix[channel];
  const customer = pick<Customer>(
    [['new', n * (inCampaign ? 1.6 : 1)], ['returning', r], ['subscriber', s]],
    key, 'customer',
  );
  const late = on.courierDelay && region === 'north' && t >= DELAY[0] && t < DELAY[1];
  const sub = customer === 'subscriber';
  const topic = pick<Topic>(
    [
      ['order_status', late ? 48 : 30],
      ['delivery_change', sub ? 17 : 11],
      ['missing_or_damaged', 13.5],
      ['refund', 7.5],
      ['subscription_change', sub ? 18 : 6],
      ['product_question', sub ? 8 : customer === 'new' ? 21 : 14],
      ['payment_problem', 7],
      ['account_login', t >= local(11, 4) ? 8.5 : 6.5],
    ],
    key, 'topic',
  );

  // Orders of the last 90 days and the size of the answer of order_lookup.
  let orders = 1;
  let interval = 30;
  if (customer === 'returning') {
    orders = pick([[1, 10], [2, 26], [3, 26], [4, 19], [5, 12], [6, 7]], key, 'orders');
    interval = Math.max(12, Math.round(80 / orders));
  } else if (sub) {
    const rhythm = pick([['weekly', 73], ['two weeks', 19], ['started lately', 8]], key, 'rhythm');
    interval = rhythm === 'two weeks' ? 14 : 7;
    orders =
      rhythm === 'weekly' ? between(10, 13, key, 'orders')
      : rhythm === 'two weeks' ? between(5, 7, key, 'orders')
      : between(2, 6, key, 'orders');
  }
  const lines = sub
    ? pick([[3, 25], [4, 38], [5, 24], [6, 13]], key, 'lines')
    : pick([[3, 12], [5, 28], [7, 28], [9, 20], [12, 12]], key, 'lines');
  const perLine = 92 + normal(key, 'perLine') * 5;
  const added = on.orderLines && t >= ORDER_LINES_AT ? 106 + normal(key, 'added') * 5 : 0;
  const perOrder = 148 + lines * (perLine + added);
  const raw = Math.round(96 + orders * perOrder + normal(key, 'raw') * 45);
  const usesOrders = u(key, 'usesOrders') < USES_ORDERS[topic];
  const cut = usesOrders && raw > MAX_CHARS;
  const hidden = cut ? orders - Math.floor((MAX_CHARS - 96) / perOrder) : 0;

  // Would the agent solve this without any special event?
  const p = sigmoid(
    logit(BASE[topic]) +
      (language === 'nl' ? -0.8 : 0) +
      (channel === 'messenger' ? -0.12 : 0) +
      (customer === 'new' ? -0.04 : 0) +
      (weekend ? -0.1 : 0) +
      (late && topic === 'order_status' ? -0.35 : 0) +
      0.022 * (day / 7) +
      0.05 * normal('day', day),
  );
  let solved = u(key, 'solved') < p;
  let reason: Reason | '' = solved
    ? ''
    : pick<Reason>(
        [['customer_asked', 43], ['no_answer_found', 27], ['complaint', late ? 24 : 15],
         ['identity_check', topic === 'account_login' || topic === 'payment_problem' ? 22 : 5]],
        key, 'reason',
      );

  // Refunds above the limit go to a person.
  const money = topic === 'refund' || topic === 'missing_or_damaged';
  const amount = money
    ? Math.round(Math.exp(Math.log(topic === 'refund' ? 22 : 17) + 0.55 * normal(key, 'amount')) * 10) / 10
    : 0;
  const limit = on.refundLimit && t >= REFUND_LIMIT_AT ? 30 : 40;
  const overLimit = money && amount > limit && u(key, 'limit') < 0.96;

  // The newest orders are missing: some conversations still work out.
  let byNumber = false;
  if (cut && solved) {
    if (u(key, 'keep') < KEEP[topic]) {
      byNumber = topic !== 'subscription_change' && topic !== 'payment_problem' && u(key, 'byNumber') < 0.5;
    } else {
      solved = false;
      reason = pick<Reason>(
        [['customer_asked', 44], ['no_answer_found', 41], ['complaint', 15]], key, 'reasonCut');
    }
  }
  if (solved && overLimit) {
    solved = false;
    reason = 'policy_limit';
    byNumber = false;
  }

  // ---------- tool calls ----------
  const calls: Call[] = [];
  let at = t + between(12, 45, key, 'firstCall') * 1000;
  let failed = false;
  const call = (tool: string, chars: number, base: number) => {
    const k = calls.length;
    const incident = on.trackingIncident && tool === 'parcel_tracking' && t >= INCIDENT[0] && t < INCIDENT[1];
    const x = u(key, 'status', tool, k);
    const status = incident && x < 0.86 ? 'timeout' : x < 0.006 ? 'timeout' : x < 0.016 ? 'error' : 'ok';
    const speed = Math.round(base * Math.exp(0.32 * normal(key, 'latency', k)));
    calls.push({
      at,
      tool,
      status,
      latency: status === 'timeout' ? 10_000 + between(1, 40, key, 'wait', k) : speed,
      chars: status === 'ok' ? Math.min(chars, MAX_CHARS) : status === 'error' ? between(60, 120, key, 'err', k) : 0,
    });
    if (status !== 'ok') failed = true;
    at += between(25, 95, key, 'gap', k) * 1000;
    return status === 'ok';
  };
  const lookup = () => call('order_lookup', raw, 210 + raw * 0.034);
  const small = (name: string, lo: number, hi: number) => between(lo, hi, key, name);

  if (usesOrders) {
    if (!lookup()) lookup();
    if (cut && !solved) {
      if (u(key, 'again1') < 0.62) lookup();
      if (u(key, 'again2') < 0.24) lookup();
    } else if (cut && byNumber) {
      call('order_lookup', Math.round(110 + perOrder), 230);
    } else if (u(key, 'again1') < 0.09) lookup();
  }
  const lost = cut && !solved;
  if (topic === 'order_status' && u(key, 'track') < (lost ? 0.45 : 0.86)) {
    if (!call('parcel_tracking', small('track', 380, 1450), 620) && u(key, 'retry') < 0.7) {
      call('parcel_tracking', small('track', 380, 1450), 620);
    }
  }
  if (topic === 'delivery_change' && !lost && u(key, 'slots') < 0.7) call('delivery_slots', small('slots', 420, 900), 340);
  if (topic === 'subscription_change') call('subscription_get', small('subget', 300, 760), 260);
  if (topic === 'product_question' || topic === 'account_login' || u(key, 'help') < 0.17) {
    const shorter = t >= local(11, 10, 14);
    const size = () => small('help' + calls.length, shorter ? 700 : 1500, shorter ? 2300 : 4600);
    call('help_search', size(), 410);
    if (u(key, 'help2') < 0.35) call('help_search', size(), 410);
  }
  if (topic === 'payment_problem') call('payment_status', small('pay', 210, 480), 380);
  if (topic === 'account_login') call('account_check', small('acc', 150, 330), 240);

  // A failed call sometimes costs the conversation.
  if (failed && solved && u(key, 'survives') > 0.55) {
    solved = false;
    reason = 'tool_failed';
  }
  if (solved) {
    if (topic === 'delivery_change') call('delivery_update', small('done', 90, 170), 450);
    if (money && u(key, 'refunded') < 0.88) call('refund_create', small('done', 110, 190), 520);
    if (topic === 'subscription_change' && u(key, 'updated') < 0.9) call('subscription_update', small('done', 90, 170), 430);
  }

  // ---------- length, return within three days, rating ----------
  const messages = Math.max(
    2,
    Math.round(5 + 1.25 * calls.length + (lost ? 2.2 : 0) + (solved ? 0 : 0.8) + normal(key, 'messages') * 2),
  );
  const minutes = Math.max(1, Math.round(messages * (0.55 + 0.9 * u(key, 'pace'))));
  const backShare = solved ? (cut && !byNumber ? 0.33 : 0.115) : lost ? 0.13 : 0.095;
  const cameBack = u(key, 'back') < backShare;
  const backAfterHours = 72 * Math.pow(u(key, 'backAfter'), 1.25);
  const rating =
    u(key, 'rated') < 0.21
      ? String(solved
          ? pick([[5, 46], [4, 31], [3, 13], [2, 5], [1, 5]], key, 'stars')
          : pick([[5, 14], [4, 21], [3, 25], [2, 19], [1, 21]], key, 'stars'))
      : '';

  return {
    key, id: '', t, day, channel, language, region, topic, customer,
    release: release(t, channel),
    amount, limit, orders, hidden, interval, cut, byNumber,
    handedOver: !solved, reason, messages, minutes, cameBack, backAfterHours, rating, calls,
  };
}

// ---------- arrivals ----------
const WEEKDAY = [1.22, 1.12, 1.05, 1.02, 0.98, 0.77, 0.84];
const HOURS = [4, 2, 1, 1, 1, 3, 9, 24, 44, 62, 72, 70, 58, 50, 48, 50, 56, 66, 74, 68, 50, 34, 19, 9];
function arrivals(on: Switches): { key: string; t: number }[] {
  const list: { key: string; t: number }[] = [];
  for (let day = 0; day < DAYS; day++) {
    const start = START + day * DAY;
    const campaign = on.campaign && start >= CAMPAIGN_AT ? 1.13 : 1;
    const volume = Math.round(
      306 * WEEKDAY[day % 7] * (1 + 0.004 * day) * campaign * (1 + 0.035 * normal('volume', day)));
    for (let k = 0; k < volume; k++) {
      const key = `${day}:${k}`;
      const hour = pick(HOURS.map((w, h) => [h, w] as [number, number]), key, 'hour');
      list.push({ key, t: start + hour * HOUR + Math.floor(u(key, 'second') * 3600) * 1000 });
    }
  }
  return list.sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1));
}
function simulate(on: Switches): Conversation[] {
  return arrivals(on).map(({ key, t }, i) => {
    const c = build(key, t, on);
    c.id = `C${30417 + i}`;
    return c;
  });
}

// ---------- transcripts ----------
type Line = ['c' | 'a', string];
type Ctx = {
  c: Conversation;
  name: string;
  hi: string; // the agent's greeting
  d: (daysAgo: number) => string; // "12 October"
  wd: (daysAgo: number) => string; // "Monday"
  seen: (newestDaysAgo: number) => string; // newest order date the agent has
  no: string; // order number
  eur: string;
};
type Scene = {
  topic: Topic;
  kind: 'solved' | 'failed' | 'cutFailed' | 'cutSolved';
  reason?: Reason;
  only?: (c: Conversation) => boolean;
  lines: (x: Ctx) => Line[];
};
const NAMES = [
  'Mia', 'Jonas', 'Clara', 'Ben', 'Nora', 'Felix', 'Ida', 'Tom', 'Greta', 'Leo', 'Ruth', 'Oskar', 'Anna', 'Paul',
  'Lena', 'Victor', 'Emma', 'Hugo', 'Sofia', 'Karl', 'Julia', 'Max', 'Alice', 'Simon', 'Vera', 'Noah', 'Elsa',
  'Adam', 'Rosa', 'Daniel', 'Judith', 'Martin', 'Olivia', 'Erik', 'Hanna', 'Peter', 'Zoe', 'Louis', 'Marta', 'Finn',
];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PASS = 'I will pass you to a colleague who can help.';
const weekly = (c: Conversation) => c.customer === 'subscriber' && c.interval === 7;
const subscriber = (c: Conversation) => c.customer === 'subscriber';
const notNew = (c: Conversation) => c.customer !== 'new';
const under = (c: Conversation) => c.amount > 5 && c.amount <= c.limit;
const calm = (c: Conversation) => !c.calls.some((k) => k.status !== 'ok') && !(c.t >= INCIDENT[0] && c.t < INCIDENT[1]);
const hour = (c: Conversation) => new Date(c.t).getUTCHours();
const did = (c: Conversation, tool: string) => c.calls.some((k) => k.tool === tool && k.status === 'ok');
const changedPlan = (c: Conversation) => subscriber(c) && did(c, 'subscription_update');
const refunded = (c: Conversation) => under(c) && did(c, 'refund_create');
const sawOrder = (c: Conversation) => did(c, 'order_lookup');
const tracked = (c: Conversation) => c.calls.some((k) => k.tool === 'parcel_tracking' && k.status === 'ok');

const SCENES: Scene[] = [
  // ----- solved, nothing special -----
  { topic: 'order_status', kind: 'solved', only: (c) => tracked(c) && hour(c) >= 7 && hour(c) < 14, lines: (x) => [
    ['c', 'Hi, where is my box?'],
    ['a', `${x.hi} Your order ${x.no} left our kitchen yesterday. The courier plans to deliver it today between 14:00 and 18:00.`],
    ['c', 'Great, thank you.'],
    ['a', 'You are welcome. Enjoy your meals!'] ] },
  { topic: 'order_status', kind: 'solved', only: tracked, lines: (x) => [
    ['c', `${x.name} here. The tracking page has not moved since ${x.wd(1)}.`],
    ['a', `${x.hi} I checked order ${x.no}. It is in the depot near you and is planned for tomorrow morning.`],
    ['c', 'Will the food still be cold?'],
    ['a', 'Yes. The cool packs last 48 hours, so it will be fine tomorrow.'],
    ['c', 'Ok, good to know.'] ] },
  { topic: 'order_status', kind: 'solved', only: (c) => tracked(c) && hour(c) >= 7 && hour(c) < 12, lines: (x) => [
    ['c', 'Can you tell me when my order arrives? I have to leave at 5.'],
    ['a', `${x.hi} Order ${x.no} should reach you between 12:00 and 15:00 today.`],
    ['c', 'Perfect.'],
    ['a', 'Is there anything else I can do?'],
    ['c', 'No, that was all.'],
    ['a', 'Have a nice day!'] ] },
  { topic: 'order_status', kind: 'solved', only: tracked, lines: (x) => [
    ['c', 'It says delivered but I do not see a box.'],
    ['a', `${x.hi} The courier noted that order ${x.no} was left with a neighbour, at number 14.`],
    ['c', 'Let me check.'],
    ['c', 'Yes! They have it. Thanks.'],
    ['a', 'Good to hear. Please put the cool items in the fridge soon.'] ] },
  { topic: 'order_status', kind: 'solved', only: (c) => tracked(c) && c.region === 'north' && c.t >= DELAY[0] && c.t < DELAY[1], lines: (x) => [
    ['c', 'My box should have been here yesterday. What is going on?'],
    ['a', `${x.hi} I am sorry. The courier has delays in your area at the moment. Order ${x.no} is now planned for tomorrow before noon.`],
    ['c', 'And if things have gone bad by then?'],
    ['a', 'Then send me a photo and I will refund those items.'],
    ['c', 'Fair enough.'] ] },
  { topic: 'order_status', kind: 'solved', only: (c) => tracked(c) && hour(c) >= 11, lines: (x) => [
    ['c', 'did my order go out already'],
    ['a', `${x.hi} Yes, order ${x.no} was packed this morning and picked up by the courier.`],
    ['c', 'ok when will it be here'],
    ['a', 'Tomorrow, between 10:00 and 13:00. You will get a message one hour before.'],
    ['c', 'thx'] ] },
  { topic: 'order_status', kind: 'solved', only: (c) => tracked(c) && hour(c) >= 15, lines: (x) => [
    ['c', 'Hello, I was not at home today. What happens with my box now?'],
    ['a', `${x.hi} The courier will try again tomorrow. Shall I ask them to leave order ${x.no} at the door if you are out?`],
    ['c', 'Yes please, next to the garage.'],
    ['a', 'Done. The note is on the parcel now.'] ] },
  { topic: 'delivery_change', kind: 'solved', lines: (x) => [
    ['c', 'I need to move my delivery to Friday.'],
    ['a', `${x.hi} I can move order ${x.no} to Friday, 9:00 to 12:00 or 16:00 to 20:00. Which one suits you?`],
    ['c', 'The evening one.'],
    ['a', 'Done. Your box will come on Friday between 16:00 and 20:00.'] ] },
  { topic: 'delivery_change', kind: 'solved', lines: (x) => [
    ['c', `Hi, ${x.name} again. We moved house, can this week's order go to the new address?`],
    ['a', `${x.hi} Of course. Please send me the new street and postcode.`],
    ['c', 'Mill Lane 8, same city.'],
    ['a', `Thank you. I changed the address for order ${x.no} and for later orders too.`],
    ['c', 'Super, thanks!'] ] },
  { topic: 'delivery_change', kind: 'solved', only: subscriber, lines: (x) => [
    ['c', 'Can the courier leave the box with the shop downstairs?'],
    ['a', `${x.hi} Yes. I added the note to order ${x.no}: leave it at the shop on the ground floor.`],
    ['c', 'Is that for every week?'],
    ['a', 'Only for this order. Shall I save it for all orders?'],
    ['c', 'Yes please.'],
    ['a', 'Saved.'] ] },
  { topic: 'missing_or_damaged', kind: 'solved', only: refunded, lines: (x) => [
    ['c', 'The salmon is missing from my box.'],
    ['a', `${x.hi} I am sorry about that. I see the salmon in order ${x.no}. I can refund ${x.eur} or add it to your next box.`],
    ['c', 'Refund please.'],
    ['a', `Done. You will see ${x.eur} on your account in 2 to 4 days.`],
    ['c', 'Thank you'] ] },
  { topic: 'missing_or_damaged', kind: 'solved', only: refunded, lines: (x) => [
    ['c', 'Two of the yoghurt jars arrived broken, everything is sticky.'],
    ['a', `${x.hi} That is annoying, sorry. I found your order ${x.no}. The refund for the jars and the items around them is ${x.eur}. Is that all right?`],
    ['c', 'Yes that is fine.'],
    ['a', `The refund of ${x.eur} is on its way.`] ] },
  { topic: 'missing_or_damaged', kind: 'solved', only: refunded, lines: (x) => [
    ['c', 'The spinach in my box is brown. Can not use it.'],
    ['a', `${x.hi} I am sorry, that should not happen. Was it only the spinach in order ${x.no}?`],
    ['c', 'The herbs too, and the salad.'],
    ['a', `Thank you. I refunded ${x.eur} for these items.`],
    ['c', 'Quick! Thanks.'],
    ['a', 'You are welcome.'] ] },
  { topic: 'refund', kind: 'solved', only: refunded, lines: (x) => [
    ['c', 'I sent back an item but got no money yet.'],
    ['a', `${x.hi} I see the return for order ${x.no}. The refund of ${x.eur} was not started, so I started it now.`],
    ['c', 'How long does it take?'],
    ['a', '2 to 4 working days.'],
    ['c', 'Ok.'] ] },
  { topic: 'refund', kind: 'solved', only: refunded, lines: (x) => [
    ['c', 'You charged me delivery and an extra item I took out before ordering.'],
    ['a', `${x.hi} You are right, order ${x.no} still has the extra item. Together with delivery that is ${x.eur}. Shall I refund it?`],
    ['c', 'Yes.'],
    ['a', `Done, ${x.eur} goes back to your card.`] ] },
  { topic: 'subscription_change', kind: 'solved', only: changedPlan, lines: (x) => [
    ['c', 'I want to pause my subscription for two weeks, we are on holiday.'],
    ['a', `${x.hi} No problem. I can pause it from next week. Your next box would then come in the third week. Is that right?`],
    ['c', 'Yes exactly.'],
    ['a', 'Your subscription is paused for two weeks. Enjoy your holiday!'] ] },
  { topic: 'subscription_change', kind: 'solved', only: changedPlan, lines: (x) => [
    ['c', 'Can I go from 3 meals to 4 meals a week?'],
    ['a', `${x.hi} Yes. Four meals for two people cost EUR 9 more a week. Shall I change it from the next box?`],
    ['c', 'yes do it'],
    ['a', 'Done. From the next box you get 4 meals.'],
    ['c', 'nice'] ] },
  { topic: 'subscription_change', kind: 'solved', only: changedPlan, lines: (x) => [
    ['c', 'Please skip next week for me.'],
    ['a', `${x.hi} I skipped next week. The week after will come as usual.`],
    ['c', 'And no fish in the boxes from now on, my son is allergic.'],
    ['a', 'I added "no fish" to your profile. It counts from the next box.'],
    ['c', 'Thanks!'] ] },
  { topic: 'product_question', kind: 'solved', lines: (x) => [
    ['c', 'Is the lentil curry gluten free?'],
    ['a', `${x.hi} Yes, the lentil curry has no gluten. The flat bread that comes with it does, so please leave that out.`],
    ['c', 'Can I swap the bread for rice?'],
    ['a', 'Yes, choose "rice instead of bread" when you pick your meals.'],
    ['c', 'Good, thank you'] ] },
  { topic: 'product_question', kind: 'solved', lines: (x) => [
    ['c', 'How long can I keep the fresh pasta in the fridge?'],
    ['a', `${x.hi} Four days in the fridge, or two months in the freezer.`],
    ['c', 'Even after opening the pack?'],
    ['a', 'After opening, please use it within a day.'] ] },
  { topic: 'product_question', kind: 'solved', only: (c) => c.customer === 'new', lines: (x) => [
    ['c', 'I have never ordered before. How big is a box for two people?'],
    ['a', `${x.hi} A box for two has 3 or 4 meals, two portions each. You can also add breakfast and fruit.`],
    ['c', 'Do I have to subscribe?'],
    ['a', 'No. You can order a single box as well.'],
    ['c', 'Cool, I will try one.'] ] },
  { topic: 'payment_problem', kind: 'solved', lines: (x) => [
    ['c', 'My card was declined but the money is gone?'],
    ['a', `${x.hi} I checked. The payment did not go through. Your bank only holds the amount and will free it within 3 days.`],
    ['c', 'So I have to order again?'],
    ['a', 'Your basket is saved. You only need to pay again, with the same card or another one.'],
    ['c', 'Okay thanks'] ] },
  { topic: 'account_login', kind: 'solved', lines: (x) => [
    ['c', 'I can not log in, it says wrong password.'],
    ['a', `${x.hi} I can send you a link to set a new password. It goes to the address in your account.`],
    ['c', 'Please do.'],
    ['a', 'Sent. The link works for 30 minutes.'],
    ['c', 'Got it, works now.'] ] },
  { topic: 'account_login', kind: 'solved', only: (c) => c.t >= local(11, 4), lines: (x) => [
    ['c', 'Why do I get a code by text message now?'],
    ['a', `${x.hi} When you log in on a new phone or computer, we now send a code by text message instead of an email.`],
    ['c', 'I did not get one.'],
    ['a', 'I sent a new code. It can take a minute.'],
    ['c', 'There it is. Thanks.'] ] },

  // ----- handed over for ordinary reasons -----
  { topic: 'order_status', kind: 'failed', reason: 'complaint', only: (c) => tracked(c) && c.customer !== 'new' && hour(c) >= 17, lines: (x) => [
    ['c', 'Third late box in a row. This is a joke.'],
    ['a', `${x.hi} I am very sorry. Order ${x.no} is with the courier and planned for tomorrow.`],
    ['c', 'I do not care about tomorrow, I had guests today. I want to make a complaint.'],
    ['a', `I understand. ${PASS}`] ] },
  { topic: 'order_status', kind: 'failed', reason: 'customer_asked', only: (c) => tracked(c) && hour(c) >= 7 && hour(c) < 16, lines: (x) => [
    ['c', 'I want to speak to someone about my order.'],
    ['a', `${x.hi} I can help with that. Order ${x.no} is on its way and arrives today before 18:00.`],
    ['c', 'I would still like to talk to a real person please.'],
    ['a', `Of course. ${PASS}`] ] },
  { topic: 'order_status', kind: 'failed', reason: 'no_answer_found', only: tracked, lines: (x) => [
    ['c', 'The tracking says my box is in a depot in another city. Why?'],
    ['a', `${x.hi} I see that order ${x.no} was sorted there yesterday.`],
    ['c', 'But why there? That is 300 km away from me.'],
    ['a', 'I do not know why it took this way, and I can not see a new delivery time.'],
    ['a', PASS] ] },
  { topic: 'delivery_change', kind: 'failed', reason: 'no_answer_found', lines: (x) => [
    ['c', 'Can you deliver to an allotment garden? There is no street number.'],
    ['a', `${x.hi} I need a street and a number to change the address of order ${x.no}.`],
    ['c', 'There is none. The courier can call me at the gate.'],
    ['a', `I can not enter an address without a number. ${PASS}`] ] },
  { topic: 'delivery_change', kind: 'failed', reason: 'customer_asked', lines: (x) => [
    ['c', 'I need a different delivery day every second week. Tuesday, then Thursday.'],
    ['a', `${x.hi} I can change one order at a time. Shall I move order ${x.no} to Thursday?`],
    ['c', 'No, I want it set up for good.'],
    ['c', 'Can I talk to someone?'],
    ['a', `Sure. ${PASS}`] ] },
  { topic: 'subscription_change', kind: 'failed', reason: 'customer_asked', only: subscriber, lines: (x) => [
    ['c', 'I want to cancel my subscription.'],
    ['a', `${x.hi} I am sorry to hear that. Would a pause of up to 8 weeks help?`],
    ['c', 'No. Cancel it. And I want a person to confirm it.'],
    ['a', `I understand. ${PASS}`] ] },
  { topic: 'subscription_change', kind: 'failed', reason: 'no_answer_found', only: subscriber, lines: (x) => [
    ['c', 'Can my sister and I share one subscription, one week each?'],
    ['a', `${x.hi} A subscription has one address. You can change the address each week.`],
    ['c', 'And two different cards?'],
    ['a', `I could not find an answer to that. ${PASS}`] ] },
  { topic: 'product_question', kind: 'failed', reason: 'no_answer_found', lines: (x) => [
    ['c', 'Which farm do the eggs in the breakfast box come from?'],
    ['a', `${x.hi} Our eggs are free range and come from farms in the region.`],
    ['c', 'Yes but which farm exactly?'],
    ['a', `I can not find the name of the farm. ${PASS}`] ] },
  { topic: 'product_question', kind: 'failed', reason: 'customer_asked', lines: (x) => [
    ['c', 'I have a strong nut allergy. Is the green pesto safe?'],
    ['a', `${x.hi} The green pesto is made without nuts, but in a kitchen that also uses nuts.`],
    ['c', 'I need to be sure. Please let me talk to somebody.'],
    ['a', `That makes sense. ${PASS}`] ] },
  { topic: 'payment_problem', kind: 'failed', reason: 'no_answer_found', lines: (x) => [
    ['c', 'I was charged twice this week.'],
    ['a', `${x.hi} I see one payment that went through and one that is still open.`],
    ['c', 'My bank shows both as paid.'],
    ['a', `I can not see that on my side. ${PASS}`] ] },
  { topic: 'payment_problem', kind: 'failed', reason: 'identity_check', lines: (x) => [
    ['c', 'I need to change the card on my account.'],
    ['a', `${x.hi} I can help. Please confirm the postcode in your account first.`],
    ['c', 'I think it is the old one, I do not remember it.'],
    ['a', `That does not match, so I can not change payment details here. ${PASS}`] ] },
  { topic: 'payment_problem', kind: 'failed', reason: 'customer_asked', lines: (x) => [
    ['c', 'My voucher did not work and I paid full price.'],
    ['a', `${x.hi} The voucher needs a basket of at least EUR 45. Yours was a little below.`],
    ['c', 'Nobody told me that. Can a person look at this?'],
    ['a', `Yes. ${PASS}`] ] },
  { topic: 'account_login', kind: 'failed', reason: 'identity_check', lines: (x) => [
    ['c', 'I lost access to my email. How do I get into my account?'],
    ['a', `${x.hi} Can you tell me the phone number in your account?`],
    ['c', 'It could be my old number.'],
    ['a', `The number does not match, so I can not open the account here. ${PASS}`] ] },
  { topic: 'account_login', kind: 'failed', reason: 'customer_asked', only: (c) => c.t >= local(11, 4), lines: (x) => [
    ['c', 'The text message code never comes.'],
    ['a', `${x.hi} I sent a new code just now. It can take a minute.`],
    ['c', 'Still nothing. Second time today.'],
    ['c', 'Put me through to someone please.'],
    ['a', `Of course. ${PASS}`] ] },
  { topic: 'missing_or_damaged', kind: 'failed', reason: 'complaint', lines: (x) => [
    ['c', 'There was a piece of plastic in my soup!!'],
    ['a', `${x.hi} I am very sorry. Is everyone all right? I see the soup in order ${x.no}.`],
    ['c', 'We are ok but this is not acceptable. I want this looked into.'],
    ['a', `You are right, this must be checked. ${PASS}`] ] },
  { topic: 'missing_or_damaged', kind: 'failed', reason: 'policy_limit', lines: (x) => [
    ['c', 'The whole box was warm when it came. The meat, the fish, all of it.'],
    ['a', `${x.hi} I am sorry. Please do not eat it. I see order ${x.no}, the items come to ${x.eur}.`],
    ['c', 'So I get that back?'],
    ['a', `Yes, but I can only refund up to EUR ${x.c.limit} myself. ${PASS}`] ] },
  { topic: 'missing_or_damaged', kind: 'failed', reason: 'policy_limit', lines: (x) => [
    ['c', 'Half of my order is missing. One bag instead of two.'],
    ['a', `${x.hi} That should not happen, sorry. The missing items in order ${x.no} cost ${x.eur}.`],
    ['c', 'Refund please, I already went to the shop.'],
    ['a', `This is above EUR ${x.c.limit}, so a colleague has to approve it. ${PASS}`] ] },
  { topic: 'refund', kind: 'failed', reason: 'policy_limit', lines: (x) => [
    ['c', 'I cancelled in time and still got charged. Please send the money back.'],
    ['a', `${x.hi} I see order ${x.no} and your cancellation. The amount is ${x.eur}.`],
    ['c', 'Right.'],
    ['a', `Refunds above EUR ${x.c.limit} need a colleague. ${PASS}`] ] },
  { topic: 'refund', kind: 'failed', reason: 'customer_asked', only: under, lines: (x) => [
    ['c', 'I only got part of my money back.'],
    ['a', `${x.hi} For order ${x.no} we refunded the items but not the delivery fee.`],
    ['c', 'The box came two days late. I want the fee too.'],
    ['a', 'The delivery fee is only refunded when a box does not arrive.'],
    ['c', 'Then let me talk to a person.'],
    ['a', PASS] ] },
  { topic: 'order_status', kind: 'failed', reason: 'tool_failed', only: (c) => c.t >= INCIDENT[0] && c.t < INCIDENT[1], lines: (x) => [
    ['c', 'Where is my delivery?'],
    ['a', `${x.hi} I see your order ${x.no}. One moment, I am checking with the courier.`],
    ['a', 'The tracking system does not answer at the moment.'],
    ['c', 'So you do not know?'],
    ['a', `Not right now, sorry. ${PASS}`] ] },

  // ----- the newest order is missing from what the agent sees: handed over -----
  { topic: 'order_status', kind: 'cutFailed', reason: 'customer_asked', only: (c) => weekly(c) && hour(c) >= 12, lines: (x) => [
    ['c', 'Hi, where is my box? It should have been here this morning.'],
    ['a', `${x.hi} Your latest box was delivered on ${x.seen(0)}.`],
    ['c', 'No, I mean the one for today.'],
    ['a', `I do not see a delivery planned for today. The last one I have is from ${x.seen(0)}.`],
    ['c', 'But I got the confirmation. Can I talk to someone?'],
    ['a', `Of course. ${PASS}`] ] },
  { topic: 'order_status', kind: 'cutFailed', reason: 'no_answer_found', only: notNew, lines: (x) => [
    ['c', `${x.name} here. My order says "on its way" since ${x.wd(1)}. When will it come?`],
    ['a', `${x.hi} Your order from ${x.seen(1)} shows as delivered.`],
    ['c', 'That is an old one, I ate that long ago.'],
    ['a', 'I am sorry. Let me look again.'],
    ['a', 'I can not find an order that is on its way right now.'],
    ['a', PASS] ] },
  { topic: 'order_status', kind: 'cutFailed', reason: 'complaint', only: weekly, lines: (x) => [
    ['c', 'my box did not come yesterday'],
    ['a', `${x.hi} I checked: your box was delivered on ${x.seen(1)} at your front door.`],
    ['c', 'yesterday!! not back then'],
    ['a', `The newest delivery I can see is ${x.seen(1)}.`],
    ['c', 'this is useless, I am a customer for two years. I want to complain'],
    ['a', `I am sorry for the trouble. ${PASS}`] ] },
  { topic: 'order_status', kind: 'cutFailed', reason: 'customer_asked', only: notNew, lines: (x) => [
    ['c', 'Can you check if my order for this week was sent?'],
    ['a', `${x.hi} I do not see an order for this week. Your last one was on ${x.seen(0)}. Would you like to place a new order?`],
    ['c', 'I did order. I paid for it as well.'],
    ['a', 'Maybe the order did not go through.'],
    ['c', 'It did, the money is gone. Please give me a person.'],
    ['a', PASS] ] },
  { topic: 'order_status', kind: 'cutFailed', reason: 'no_answer_found', only: (c) => weekly(c) && hour(c) >= 7 && hour(c) < 18, lines: (x) => [
    ['c', 'Will my box be late again this week?'],
    ['a', `${x.hi} Which box do you mean? The last one on my list came on ${x.seen(0)}.`],
    ['c', 'The one that is due today of course.'],
    ['a', 'I have no box with that date.'],
    ['c', 'strange, I see it in the app'],
    ['a', `I can not explain that from here. ${PASS}`] ] },
  { topic: 'order_status', kind: 'cutFailed', reason: 'customer_asked', only: (c) => weekly(c) && hour(c) >= 7 && hour(c) < 18, lines: (x) => [
    ['c', 'Hello. Tracking link please for the delivery today.'],
    ['a', `${x.hi} Here is the status of your last delivery: arrived on ${x.seen(0)}, 11:20.`],
    ['c', `I had a delivery after that one too. And today is ${x.wd(0)}, that is my day.`],
    ['a', `I only see deliveries up to ${x.seen(0)}.`],
    ['c', 'Human please'],
    ['a', PASS] ] },
  { topic: 'delivery_change', kind: 'cutFailed', reason: 'no_answer_found', only: weekly, lines: (x) => [
    ['c', 'Please move tomorrow\'s delivery to Saturday.'],
    ['a', `${x.hi} I can not move that one, your order from ${x.seen(-1)} is already delivered.`],
    ['c', 'Not that one. Tomorrow.'],
    ['a', 'I do not see an open order for tomorrow, so there is nothing I can move.'],
    ['a', PASS] ] },
  { topic: 'delivery_change', kind: 'cutFailed', reason: 'customer_asked', only: weekly, lines: (x) => [
    ['c', 'I am away on my delivery day this week. Can the box go to my neighbour?'],
    ['a', `${x.hi} All your orders are delivered already, the last one on ${x.seen(-1)}.`],
    ['c', 'There is one coming tomorrow.'],
    ['a', 'I am sorry, I do not find it. Did you maybe skip this week?'],
    ['c', 'No I did not skip. I just want to talk to somebody who can see my orders.'],
    ['a', `I understand. ${PASS}`] ] },
  { topic: 'delivery_change', kind: 'cutFailed', reason: 'customer_asked', only: notNew, lines: (x) => [
    ['c', 'Wrong address on my new order, I need to change it before it ships.'],
    ['a', `${x.hi} The order I have is from ${x.seen(-2)} and it can not be changed any more.`],
    ['c', 'I ordered last night!'],
    ['a', 'I do not see an order from last night.'],
    ['c', 'Then please connect me to a person, it is urgent.'],
    ['a', PASS] ] },
  { topic: 'delivery_change', kind: 'cutFailed', reason: 'no_answer_found', only: weekly, lines: (x) => [
    ['c', 'Can I get this week\'s box in the evening instead?'],
    ['a', `${x.hi} Let me check your open orders.`],
    ['a', `I find no open order. The latest is from ${x.seen(-1)}, delivered.`],
    ['c', 'My app shows a box for tomorrow, 9 to 12.'],
    ['a', `I can not see that one. ${PASS}`] ] },
  { topic: 'missing_or_damaged', kind: 'cutFailed', reason: 'customer_asked', only: weekly, lines: (x) => [
    ['c', 'The chicken was missing in the box I got yesterday.'],
    ['a', `${x.hi} Sorry to hear that. In your order from ${x.seen(1)} I see no chicken, so nothing was missing.`],
    ['c', 'I said yesterday. Not that one.'],
    ['a', `The newest order I can see is ${x.seen(1)}.`],
    ['c', 'Ok get me a human.'],
    ['a', PASS] ] },
  { topic: 'missing_or_damaged', kind: 'cutFailed', reason: 'no_answer_found', only: (c) => notNew(c) && hour(c) >= 10, lines: (x) => [
    ['c', 'Two packs of tomatoes from today are squashed. Photo attached.'],
    ['a', `${x.hi} Thank you for the photo. Which order is it from? I see none from today.`],
    ['c', 'The one that came an hour ago.'],
    ['a', `My list ends with ${x.seen(0)}. A refund for that order is too late, the time limit is 7 days.`],
    ['c', 'But it is from TODAY'],
    ['a', `I can not find it. ${PASS}`] ] },
  { topic: 'missing_or_damaged', kind: 'cutFailed', reason: 'complaint', only: weekly, lines: (x) => [
    ['c', 'Milk leaked over everything in this week\'s box.'],
    ['a', `${x.hi} I am sorry. Your last box is from ${x.seen(1)}. That is more than 7 days ago, so I can not refund it.`],
    ['c', 'It came yesterday. Are you serious?'],
    ['a', 'I do not see a box from yesterday.'],
    ['c', 'I pay every week and now I have to prove I got a box? I want to file a complaint.'],
    ['a', `I am sorry. ${PASS}`] ] },
  { topic: 'missing_or_damaged', kind: 'cutFailed', reason: 'no_answer_found', only: weekly, lines: (x) => [
    ['c', 'No recipe cards and no rice in my box.'],
    ['a', `${x.hi} Which box do you mean?`],
    ['c', 'The latest one, from yesterday.'],
    ['a', `The latest one I have is ${x.seen(1)}, and it had no rice in it.`],
    ['c', 'Then you have the wrong box.'],
    ['a', `That may be. I do not have a newer one. ${PASS}`] ] },
  { topic: 'refund', kind: 'cutFailed', reason: 'no_answer_found', only: notNew, lines: (x) => [
    ['c', 'I cancelled my order two days ago. When do I get the refund?'],
    ['a', `${x.hi} I do not see a cancelled order. Your last order is from ${x.seen(2)} and was delivered.`],
    ['c', 'I have the mail that says it is cancelled.'],
    ['a', `I can not find that order. ${PASS}`] ] },
  { topic: 'refund', kind: 'cutFailed', reason: 'customer_asked', only: weekly, lines: (x) => [
    ['c', 'I was promised a refund for this week\'s box.'],
    ['a', `${x.hi} For your order from ${x.seen(3)} there is no open refund.`],
    ['c', `The box came on ${x.wd(3)}. Not weeks ago.`],
    ['a', 'I do not have an order with that date.'],
    ['c', 'Can someone else look at it?'],
    ['a', `Yes. ${PASS}`] ] },

  // ----- the newest order is missing from what the agent sees: still solved -----
  { topic: 'order_status', kind: 'cutSolved', only: (c) => c.byNumber && weekly(c) && tracked(c) && hour(c) >= 8 && hour(c) < 16, lines: (x) => [
    ['c', 'Where is my box today?'],
    ['a', `${x.hi} The last box I see is from ${x.seen(0)}. Do you have an order number?`],
    ['c', `${x.no}`],
    ['a', `Thank you, now I have it. Order ${x.no} is with the courier and arrives before 17:00.`],
    ['c', 'ok thanks'] ] },
  { topic: 'missing_or_damaged', kind: 'cutSolved', only: (c) => c.byNumber && refunded(c), lines: (x) => [
    ['c', 'One of the meals was missing in my box yesterday.'],
    ['a', `${x.hi} I do not see an order from yesterday. Can you give me the order number?`],
    ['c', `It says ${x.no} on the paper.`],
    ['a', `Found it. The missing meal costs ${x.eur}. Shall I refund it?`],
    ['c', 'Yes please.'],
    ['a', 'Done.'] ] },
  { topic: 'delivery_change', kind: 'cutSolved', only: (c) => c.byNumber, lines: (x) => [
    ['c', 'Need to change the time for my next delivery.'],
    ['a', `${x.hi} I find no open order. Could you send me the order number from your confirmation?`],
    ['c', `${x.no}`],
    ['a', `Thanks. Order ${x.no} can come tomorrow from 16:00 to 20:00 instead. Shall I change it?`],
    ['c', 'Yes'],
    ['a', 'Changed.'] ] },
  { topic: 'refund', kind: 'cutSolved', only: (c) => !c.byNumber && refunded(c) && weekly(c), lines: (x) => [
    ['c', 'A few weeks ago you promised me money back for a bad avocado box. Nothing came.'],
    ['a', `${x.hi} I see it. The refund of ${x.eur} was noted but never sent. I sent it now.`],
    ['c', 'Finally. Thank you.'],
    ['a', 'Sorry for the wait. It takes 2 to 4 working days.'] ] },
  { topic: 'order_status', kind: 'cutSolved', only: (c) => !c.byNumber && weekly(c), lines: (x) => [
    ['c', 'Did my box go out this week?'],
    ['a', `${x.hi} I see your box from ${x.seen(0)}, it was delivered. I do not see a newer one yet.`],
    ['c', 'Hm ok, maybe I skipped it. I will check in the app.'],
    ['a', 'Good idea. You find it under "My boxes".'] ] },
];

type Transcript = { conversation_id: string; messages: { from: string; text: string }[] };
function writeTranscripts(all: Conversation[]): Transcript[] {
  const used = new Set<string>();
  const out: { t: number; transcript: Transcript }[] = [];
  let nameIndex = 0;

  const play = (scene: Scene, index: number, from: number, to: number, round: string) => {
    const kindOf = (c: Conversation) =>
      c.cut ? (c.handedOver ? 'cutFailed' : 'cutSolved') : c.handedOver ? 'failed' : 'solved';
    const aboutOrder = ['order_status', 'delivery_change', 'missing_or_damaged', 'refund'].includes(scene.topic);
    const pool = all.filter((c) =>
      !unlogged(c) && (!aboutOrder || sawOrder(c)) &&
      c.t >= from && c.t < to && !used.has(c.id) && c.language === 'en' && c.topic === scene.topic &&
      kindOf(c) === scene.kind && (!scene.reason || c.reason === scene.reason) &&
      (scene.reason === 'tool_failed' || calm(c)) && (!scene.only || scene.only(c)));
    if (pool.length === 0) return;
    const c = pool[Math.floor(u('scene', index, round) * pool.length)];
    used.add(c.id);
    const date = (daysAgo: number) => new Date(c.t - daysAgo * DAY);
    const d = (daysAgo: number) => `${date(daysAgo).getUTCDate()} ${MONTHS[date(daysAgo).getUTCMonth()]}`;
    const name = NAMES[(nameIndex++ * 7) % NAMES.length];
    const lines = scene.lines({
      c, name, d,
      hi: c.release === '3.8'
        ? pick([['Thanks for reaching out!', 1], ['Happy to help!', 1], ['Good to hear from you!', 1]], c.id, 'hi')
        : pick([['Hello.', 2], ['Hello, thank you for your message.', 1]], c.id, 'hi'),
      wd: (daysAgo) => WEEKDAYS[date(daysAgo).getUTCDay()],
      seen: (newestDaysAgo) => d(newestDaysAgo + c.hidden * c.interval),
      no: `R-${between(610000, 689999, c.id, 'number')}`,
      eur: `EUR ${c.amount.toFixed(2)}`,
    });
    // The row in conversations.csv has the length of the written conversation.
    c.messages = lines.length;
    c.minutes = Math.max(2, Math.round(lines.length * (0.6 + 0.8 * u(c.id, 'pace2'))));
    // Calls stay inside the conversation.
    const span = c.minutes * MIN - 40_000;
    c.calls.forEach((k, i) => {
      k.at = c.t + 15_000 + Math.floor(((i + u(c.id, 'callAt', i) * 0.6) * span) / c.calls.length / 1000) * 1000;
    });
    out.push({
      t: c.t,
      transcript: {
        conversation_id: c.id,
        messages: lines.map(([who, text]) => ({ from: who === 'c' ? 'customer' : 'agent', text })),
      },
    });
  };

  SCENES.forEach((scene, i) => {
    const rareEarlier = scene.kind === 'cutFailed' && ![0, 1].includes(i % 5) ? false : true;
    if (rareEarlier) play(scene, i, START, ORDER_LINES_AT, 'earlier');
    play(scene, i, local(11, 9), START + DAYS * DAY, 'last');
  });
  return out.sort((a, b) => a.t - b.t).map((x) => x.transcript);
}

// ---------- files ----------
function csv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

function conversationRows(all: Conversation[]): (string | number)[][] {
  const rows: { order: number; row: (string | number)[] }[] = [];
  for (const c of all) {
    let logged = c.t;
    if (c.channel === 'messenger' && c.t >= MESSENGER_CLOCK[0] && c.t < MESSENGER_CLOCK[1]) logged += HOUR;
    const windowOver = c.t + 3 * DAY <= EXTRACT_AT;
    const backKnown = c.cameBack && c.t + c.backAfterHours * HOUR <= EXTRACT_AT;
    const back = windowOver ? (c.cameBack ? 'yes' : 'no') : backKnown ? 'yes' : '';
    const m = (name: string) => u(c.id, 'mess', name);
    const oldApp = c.channel === 'messenger' && c.t < local(10, 20, 10);
    const row = [
      c.id,
      stamp(logged),
      c.channel,
      oldApp ? c.language.toUpperCase() : c.language,
      m('region') < 0.012 ? '' : c.region,
      m('topic') < 0.014 ? '' : m('topic') > 0.996 ? c.topic.replaceAll('_', ' ') : c.topic,
      m('customer') < (c.channel === 'messenger' ? 0.05 : 0.018) ? '' : c.customer,
      m('release') < 0.004 ? '' : c.release,
      m('messages') < 0.003 ? 0 : c.messages,
      m('minutes') < 0.0025 ? -between(1, 9, c.id, 'neg') : c.minutes,
      c.handedOver ? 'yes' : 'no',
      c.handedOver && m('reason') < 0.025 ? '' : c.reason,
      back,
      c.rating,
    ];
    rows.push({ order: c.t, row });
    if (m('double') < 0.004) {
      const again = [...row];
      if (m('double2') < 0.3) again[13] = '';
      rows.push({ order: c.t + between(1, 90, c.id, 'later') * MIN, row: again });
    }
  }
  rows.sort((a, b) => a.order - b.order);
  return [
    ['conversation_id', 'started_at', 'channel', 'language', 'region', 'topic', 'customer_type', 'agent_release',
      'messages', 'minutes', 'handed_over', 'handover_reason', 'came_back_3d', 'rating'],
    ...rows.map((r) => r.row),
  ];
}

// A few conversations are missing in the tool log.
function unlogged(c: Conversation): boolean {
  return (c.t >= LOG_GAP[0] && c.t < LOG_GAP[1]) || u(c.id, 'nolog') < 0.005;
}

function callRows(all: Conversation[]): (string | number)[][] {
  const rows: { at: number; row: (string | number)[] }[] = [];
  for (const c of all) {
    if (unlogged(c)) continue;
    c.calls.forEach((k, i) => {
      const at = toUtc(k.at);
      const row = [c.id, stamp(at, true), k.tool, k.status, k.latency, k.chars];
      rows.push({ at, row });
      if (u(c.id, 'callTwice', i) < 0.0014) rows.push({ at, row });
    });
  }
  // Test calls of the engineering team, not linked to a conversation in the table.
  for (let i = 0; i < 26; i++) {
    const at = toUtc(START + Math.floor(u('test', i) * DAYS) * DAY + between(9, 16, 'test', i, 'h') * HOUR + between(0, 3599, 'test', i, 's') * 1000);
    rows.push({ at, row: [`T${between(100, 999, 'test', i, 'id')}`, stamp(at, true), 'help_search', 'ok', between(200, 600, 'test', i, 'l'), between(300, 900, 'test', i, 'c')] });
  }
  rows.sort((a, b) => a.at - b.at || (String(a.row[0]) < String(b.row[0]) ? -1 : 1));
  return [['conversation_id', 'called_at', 'tool', 'status', 'latency_ms', 'response_chars'], ...rows.map((r) => r.row)];
}

const CHANGES: string[][] = [
  ['date', 'time', 'area', 'change', 'reported_by'],
  ['2026-10-13', '10:00', 'agent', 'Release 3.6 on all channels: shorter greetings, better at reading addresses', 'agent team'],
  ['2026-10-15', '', 'marketing', 'Autumn newsletter sent to all customers', 'marketing'],
  ['2026-10-20', '10:00', 'agent', 'Release 3.7 on all channels: can add a courier note to an order; language codes in the messenger log now lower case', 'agent team'],
  ['2026-10-21', '01:00', 'data', 'Maintenance of the tool log until 07:00', 'data team'],
  ['2026-10-22', '', 'order service', 'Search by postcode is faster', 'shop engineering'],
  ['2026-10-25', '03:00', 'general', 'Clocks go back one hour', ''],
  ['2026-10-29', '', 'products', '14 new winter recipes and a vegan breakfast box', 'products'],
  ['2026-11-02', '', 'agent', 'Agent now answers in Dutch as well', 'agent team'],
  ['2026-11-03', '11:00', 'data', 'Time stamps in the messenger log corrected', 'data team'],
  ['2026-11-04', '', 'account', 'Login code for new devices comes by text message instead of email', 'shop engineering'],
  ['2026-11-05', '', 'order service', 'Database moved to new hardware during the night', 'shop engineering'],
  ['2026-11-06', '', 'delivery', 'Courier reports delays in the north region, expected to last about a week', 'logistics'],
  ['2026-11-08', '', 'order service', 'Packaging material and weight added to order lines, needed for the yearly recycling report', 'shop engineering'],
  ['2026-11-09', '', 'marketing', 'Welcome offer for new customers starts: 30% off the first box, until 22 November', 'marketing'],
  ['2026-11-09', '', 'staffing', 'Evening shift in customer service: people answer until 22:00 (before: 20:00)', 'customer service'],
  ['2026-11-09', '10:00', 'agent', 'Release 3.8 starts on app: newer version of the language model, friendlier tone. Web follows on 11 November, messenger on 13 November', 'agent team'],
  ['2026-11-10', '', 'policy', 'Agent refunds up to EUR 30 by itself (before: EUR 40)', 'finance'],
  ['2026-11-10', '14:00', 'help articles', 'Help articles rewritten, shorter and in plain language', 'customer service'],
  ['2026-11-11', '13:10', 'delivery', 'Parcel tracking of the courier not available until 16:40', 'logistics'],
];

const DICTIONARY = `# Data dictionary

The company sells recipe boxes and fresh food online, by subscription and as single orders. An automated agent answers customers in chat. It can look things up and change things through tools, and it can hand a conversation over to a person.

Extract taken on Monday 16 November 2026 at 06:00 local time. It covers Monday 12 October to Sunday 15 November 2026.

"Solved without a human" in the weekly report is the share of conversations with handed_over = no.

## conversations.csv: one row per conversation

- conversation_id: identifier of the conversation
- started_at: time of the first message, local time
- channel: where the customer wrote: app, web or messenger
- language: language of the conversation
- region: delivery region of the customer
- topic: main topic, set by the agent at the end of the conversation
- customer_type: new (first order or no order yet), returning (has ordered before, no subscription), subscriber (active subscription)
- agent_release: release of the agent that led the conversation
- messages: number of messages from the customer and the agent
- minutes: time from the first to the last message
- handed_over: yes if the conversation was passed to a person, otherwise no
- handover_reason: main reason for the handover, chosen by the agent from a fixed list
- came_back_3d: yes if the same customer wrote again within three days, empty if the three days are not over yet and the customer has not written again
- rating: stars from 1 to 5 given by the customer, empty if none

## tool_calls.csv: one row per call the agent made to another system

- conversation_id: conversation in which the call was made
- called_at: time of the call, UTC
- tool: name of the tool
- status: ok, error or timeout, as reported by the tool
- latency_ms: time until the answer arrived, in milliseconds
- response_chars: length of the answer the agent received, in characters

Tools:

- order_lookup: orders of the customer in the last 90 days with their lines, or one order if called with an order number
- parcel_tracking: status of a parcel from the courier
- delivery_slots: free delivery times
- delivery_update: changes time, place or address of a delivery
- refund_create: starts a refund
- subscription_get: details of the subscription
- subscription_update: changes, pauses or ends the subscription
- help_search: searches the help articles and product pages
- payment_status: status of the last payments
- account_check: checks whether an account exists and is open

## changes.csv: change log, filled in by the teams themselves

- date: day of the change, as reported
- time: local time, if reported
- area: part of the company
- change: description by the team
- reported_by: team that made the entry

## transcripts.jsonl: one conversation per line

- conversation_id: link to conversations.csv
- messages: list of messages in order; "from" is customer or agent, "text" is the message

The transcripts were picked by hand by customer service, from English conversations only. About half are from the last week. They are not a random sample.
`;

// ---------- run ----------
const outDir = process.argv[2];
if (!outDir) {
  console.error('Usage: node make.ts <output folder>');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const all = simulate(REAL);
const transcripts = writeTranscripts(all);
writeFileSync(join(outDir, 'conversations.csv'), csv(conversationRows(all)));
writeFileSync(join(outDir, 'tool_calls.csv'), csv(callRows(all)));
writeFileSync(join(outDir, 'changes.csv'), csv(CHANGES));
writeFileSync(join(outDir, 'transcripts.jsonl'), transcripts.map((x) => JSON.stringify(x)).join('\n') + '\n');
writeFileSync(join(outDir, 'dictionary.md'), DICTIONARY);

// ---------- truth table, stdout only ----------
const weekRate = (list: Conversation[], week: number) => {
  const part = list.filter((c) => Math.floor(c.day / 7) === week);
  return (100 * part.filter((c) => !c.handedOver).length) / part.length;
};
const show = (label: string, list: Conversation[]) =>
  console.log(label.padEnd(34), [0, 1, 2, 3, 4].map((w) => weekRate(list, w).toFixed(2)).join('  '));
show('as it happened', all);
for (const name of Object.keys(REAL) as (keyof Switches)[]) {
  show(`without ${name}`, simulate({ ...REAL, [name]: false }));
}
show('without orderLines, refundLimit', simulate({ ...REAL, orderLines: false, refundLimit: false }));
show('without any event', simulate({
  orderLines: false, refundLimit: false, trackingIncident: false, courierDelay: false, campaign: false, dutch: false,
}));
