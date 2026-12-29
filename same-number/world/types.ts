// The shapes that go in and out. contract.md says what they mean.

/** A day in Lower Perch, `2026-03-31`. */
export type Day = string;
/** A moment that means the same everywhere, `2026-12-14T04:10:00Z`. */
export type Moment = string;

export type Role = 'finance' | 'sales' | 'care' | 'warehouse' | 'founder';
export type Who = { kind: 'person' | 'agent'; name: string; role: Role };

export type Measure =
  | 'orders' | 'pieces' | 'customers' | 'new_customers' | 'returned_orders' | 'return_rate' | 'on_time_rate' | 'days_to_ship'
  | 'net_sales' | 'refunded' | 'average_order' | 'margin' | 'margin_rate';
export type Unit = 'orders' | 'pieces' | 'customers' | 'percent' | 'days' | 'USD';
export type Split = 'month' | 'shop' | 'type' | 'product';
export type FilterKey = 'shop' | 'type' | 'product';

export type Period = { month: string } | { quarter: string } | { year: string } | { from: Day; to: Day };

export type Question = {
  measure: Measure;
  period: Period;
  split?: Split;
  filter?: { [key in FilterKey]?: string | string[] };
  /** What the person typed. It changes nothing. */
  said?: string;
  who: Who;
};

export type Part = { part: string; value: number } | { part: string; value: null; no: 'nothing_to_count' };

export type Answer = {
  measure: Measure;
  value: number;
  unit: Unit;
  period: { from: Day; to: Day };
  split: Split | null;
  filter: { [key in FilterKey]?: string[] };
  /** Only with a split. */
  parts?: Part[];
  /** Only with a split. */
  addsUp?: boolean;
  /** `measure@version`, sorted. */
  definitions: string[];
  words: string;
  canChange: boolean;
  finalOn: Day;
  asOf: Moment;
};

export type Reason =
  | 'bad_question' | 'who_are_you' | 'unknown_measure' | 'not_for_you' | 'not_that_way' | 'unknown_value' | 'before_records' | 'not_yet'
  | 'days_missing' | 'whole_months_only' | 'too_small' | 'nothing_to_count' | 'not_yours' | 'bad_setting' | 'too_late';
/** The same line every time for the same reason. */
export type No = { no: Reason; words: string };

export type Listing = {
  measures: { measure: Measure; name: string; unit: Unit; splits: Split[]; filters: FilterKey[] }[];
  values: { [key in FilterKey]: string[] };
};

export type OrderKind = 'canceled' | 'exchange' | 'staff' | 'test' | 'unpaid';
export type Settings = { leaveOut?: OrderKind[]; windowDays?: number; judgedBy?: 'shipped' | 'delivered'; graceDays?: number };
export type Version = { version: number; from: Day; settings: Settings; words: string };
export type Explanation = { measure: Measure; name: string; unit: Unit; owner: string; buildsOn: Measure[]; versions: Version[] };

export type Change = { measure: Measure; from: Day; set: Settings; who: Who };
export type Changed = { ok: true; measure: Measure; version: number; from: Day };

export type Usage = {
  used: { measure: Measure | null; kind: Who['kind'] | null; name: string | null; role: Role | null; answered: number; refused: number; reasons: { [reason in Reason]?: number } }[];
  never: Measure[];
};

/** One line into `tool`. */
export type ToolLine =
  | { id: number | string; do: 'hello'; who: Who }
  | { id: number | string; do: 'list' }
  | { id: number | string; do: 'ask'; question: Omit<Question, 'who'> }
  | { id: number | string; do: 'explain'; measure: string };
export type ToolReply = { id: number | string | null; answer: Listing | Answer | Explanation | No };

/** `export.json`, which comes with the tables. */
export type Export = {
  company: string;
  zone: string;
  /** The moment at which the tables were copied. */
  takenAt: Moment;
  recordsFrom: Day;
  /** Days of a table that did not arrive. */
  missing: { table: 'orders' | 'payments' | 'returns' | 'shipments' | 'refunds'; from: Day; to: Day }[];
};
