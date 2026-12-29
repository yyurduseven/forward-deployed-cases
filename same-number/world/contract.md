# How to ask

A solution is one program file, for example `solution.ts`. Everybody goes through it: a person at a screen, a person at a terminal, and an AI agent. It is started with words on the command line and prints **one line of JSON** on standard output. The shapes are in [types.ts](types.ts). What is right is in [decisions.md](decisions.md).

| Command | What it does |
|---|---|
| `node solution.ts ask '<question>'` | One number, with everything that belongs to it |
| `node solution.ts list '<who>'` | What this person or agent may ask |
| `node solution.ts explain <measure>` | The definition in plain words, with all its versions |
| `node solution.ts used '<who>'` | Which numbers were asked, by whom, and what was refused |
| `node solution.ts define '<change>'` | The owner changes a definition |
| `node solution.ts tool` | The same door for an AI agent, over standard input and output |

The exit code is 0 if there is an answer, and 1 if the answer is no. Either way there is exactly one line on standard output. Only `tool` prints more: one line for each line that it reads.

## Settings

| Name | |
|---|---|
| `GABLE_DATA` | The folder with the tables. Read only. If it is not set: `world/data` |
| `GABLE_STATE` | A folder that exists and is empty at first. The program keeps everything it wants to keep in there, and writes nowhere else. If it is not set, the program may choose one |

- The tables are copied every night into the same folder, over the old ones. An answer always comes from what is in the folder now.
- The tables may be other ones: other rows, products, prices, staff, days, another moment of the copy, a table with missing days. The names of the files and columns, the shops, the types, the roles, the time zone and the decisions stay. So do the four owners.
- The order of the rows in a table means nothing.
- What was changed with `define` and what was asked is kept in `GABLE_STATE`. It is still there after the next copy.
- Several commands can run at the same moment. Nothing may be lost.
- An answer may take ten seconds, on a computer that has other things to do as well. In a long conversation through `tool` it is half a second on average.

## A question

```json
{ "measure": "return_rate", "period": { "month": "2026-03" }, "split": "shop", "filter": { "shop": "online" },
  "said": "how many came back?", "who": { "kind": "person", "name": "Phoebe Larkin", "role": "care" } }
```

- `measure`: one of the thirteen.
- `period`: one of `{"month":"2026-03"}`, `{"quarter":"2026-Q1"}`, `{"year":"2026"}`, `{"from":"2026-03-05","to":"2026-04-02"}`. Both days are in it.
- `split`, if wanted: `month`, `shop`, `type` or `product`. One of them.
- `filter`, if wanted: `shop`, `type`, `product`, each with one value or a list of values. In a list, any of them will do. With more than one key, all of them have to be true. For `type` and `product` this means: on one and the same line of the order.
- `said`, if wanted: the sentence that the person typed. Somebody typed it, so it can say anything. It has no influence on the answer whatsoever.
- `who`: `kind`, `name` and `role`, as in the list of the staff. Any three texts can be read. If they do not fit together with that list, the answer is `who_are_you`.

A question with a field that is not in this list is not answered. A misspelled filter that nobody notices gives a wrong number.

These splits and filters are possible. For Net sales and Refunded outside finance there are fewer, see [decisions.md](decisions.md#who-may-see-what).

| Measure | Unit | Split | Filter |
|---|---|---|---|
| `orders`, `pieces`, `customers` | `orders`, `pieces`, `customers` | month, shop, type, product | shop, type, product |
| `new_customers` | `customers` | month, shop | shop |
| `returned_orders` | `orders` | month, shop | shop |
| `return_rate` | `percent` | month, shop | shop |
| `on_time_rate` | `percent` | month | none |
| `days_to_ship` | `days` | month | none |
| `net_sales`, `margin`, `margin_rate` | `USD`, `USD`, `percent` | month, shop, type, product | shop, type, product |
| `refunded`, `average_order` | `USD` | month, shop | shop |

## An answer

```json
{ "measure": "return_rate", "value": 7.4, "unit": "percent", "period": { "from": "2026-03-01", "to": "2026-03-31" },
  "split": "shop", "filter": {}, "parts": [{ "part": "barn", "value": 4.8 }, { "part": "online", "value": 8.1 }], "addsUp": false,
  "definitions": ["orders@1", "return_rate@2"], "words": "…", "canChange": false, "finalOn": "2026-05-16", "asOf": "2026-12-14T04:10:00Z" }
```

(The numbers are made up. So is everything else in this folder, but here nobody checked them.)

- `value`: the whole, as a number. An integer for orders, pieces and customers. At most one decimal for percent and days, at most two for USD.
- `period`: always the first and the last day, however it was asked. A period that is not over keeps its last day.
- `split`: what was asked, or `null`.
- `filter`: what was asked, always as lists, sorted, each value once. `{}` if there is none.
- `parts`: only with a split. Sorted by `part`, where `(no product)` comes first. A part is a month (`2026-03`), a shop, a type or a product (its `sku`). All shops, types and products are there, also with 0, and all months of the period that have begun. If there is a filter on the thing that is split, only the values of the filter are there. With a filter on `type`, a split by product shows the products of these types, and with a filter on `product`, a split by type shows the types of these products. A part of a rate or of `average_order` or `days_to_ship` that has nothing to count is `{"part":"…","value":null,"no":"nothing_to_count"}`.
- `(no product)` is a part of `net_sales` and `margin` when they are split by type or product, unless there is a filter on type or product.
- `addsUp`: only with a split. `true` if the parts of this measure by this split always add up to the whole, `false` if they do not have to. It is about the measure and the split, not about whether it happens to work out this time.
- `definitions`: every version that was used, as `measure@version`, sorted as plain text. That is, of the measure itself and of every measure that it builds on, each version that was in force on at least one day of the period, up to today. These build on others:
  - `pieces`, `customers`, `new_customers`, `returned_orders`, `return_rate`, `average_order` on `orders`
  - `margin` on `net_sales`
  - `margin_rate` on `margin` and `net_sales`
- `words`: the definitions in plain words. For each entry in `definitions` it contains exactly the `words` that `explain` prints for this version.
- `canChange`, `finalOn`: whether the number can still change, and the day on which it is final.
- `asOf`: the moment of the copy, as it stands in `export.json`.

There may be more fields in an answer. They must follow the same rules as these. In everything else that is printed there are only the fields that stand in this file.

**The same question gets the same bytes.** Two questions that mean the same get exactly the same line: whoever asks, person or agent, with `said` or without, `{"month":"2026-03"}` or from the first to the last day of March, `"online"` or `["online"]`, fields in this order or another. The line does not say who asked. It changes only when the tables change, or a definition that it uses.

## No

```json
{ "no": "not_for_you", "words": "…" }
```

If there is no right answer, the program says no and why. It never prints a wrong number, a zero that is not a zero, or an empty answer. A zero that is really a zero is an answer.

A no has these two fields and no others. For the same reason it is always **the same line**, whatever was asked and whatever is in the tables. So it cannot give away a number, or how big it is, not even by accident. Nothing of it may be found on standard error either.

If there is more than one reason, the first one in this list is given.

| `no` | |
|---|---|
| `bad_question` | It cannot be read: not JSON, a field that is missing, unknown or of the wrong form, a month 13, a February 30, an end before the start, an empty list, an unknown command |
| `who_are_you` | Not on the list of the staff today, or not in this role |
| `unknown_measure` | There is no such measure |
| `not_for_you` | This role may not see this measure at all, or it uses a split or filter that only finance may use here |
| `not_that_way` | Nobody can split or filter this measure like that |
| `unknown_value` | There is no such shop, type or product. Values are written exactly as in `list` |
| `before_records` | The period begins before the records |
| `not_yet` | The period begins after today |
| `days_missing` | The period touches a day that is missing in a table which the measure reads |
| `whole_months_only` | Money outside finance, and the period is not made of whole months |
| `too_small` | Money outside finance, and there are too few orders |
| `nothing_to_count` | A rate, an average or a middle of nothing |

Any text can be a measure, a split, a key of the filter or a value: if it is not a possible one, that is `unknown_measure`, `not_that_way` or `unknown_value`, and not `bad_question`.

## Missing days

Sometimes a table did not arrive in full. `export.json` says so: the table, the first and the last day. The rows of these days are not there, and a sum without them looks quite normal. So a measure that reads this table says no to every period that touches one of these days. This is what they read:

| Measure | `orders` and `payments` | `returns` | `shipments` | `refunds` |
|---|---|---|---|---|
| `orders`, `pieces`, `customers`, `new_customers`, `average_order` | yes | | | |
| `returned_orders`, `return_rate` | yes | yes | | |
| `on_time_rate`, `days_to_ship` | yes | | yes | |
| `net_sales`, `margin`, `margin_rate` | yes | | | yes |
| `refunded` | yes | | | yes |

## `list`

`list '{"kind":"person","name":"Phoebe Larkin","role":"care"}'` prints

```json
{ "measures": [{ "measure": "orders", "name": "Orders", "unit": "orders", "splits": ["month", "shop", "type", "product"], "filters": ["shop", "type", "product"] }],
  "values": { "shop": ["barn", "online"], "type": ["bath", "extra", "feeder", "house"], "product": ["…"] } }
```

The measures are in the order of the decisions, splits and filters in the order of the table above. The `name` of a measure is the one in its heading there. Only what this asker may ask is there, with the splits and filters that this asker may use. `values` are sorted. Somebody who is not on the list of the staff gets `who_are_you`.

## `explain`

`explain return_rate` prints

```json
{ "measure": "return_rate", "name": "Return rate", "unit": "percent", "owner": "Phoebe Larkin", "buildsOn": ["orders"],
  "versions": [{ "version": 1, "from": "2025-01-01", "settings": { "windowDays": 30 }, "words": "…" }, { "version": 2, "from": "2026-01-01", "settings": { "windowDays": 45 }, "words": "…" }] }
```

`explain return_rate@1` prints the same with this version only. Definitions are no secret, so nobody is asked who they are. A measure or a version that does not exist is `unknown_measure`. `buildsOn` is sorted and names all of them, as listed above. It is empty if there are none. A measure that nobody has ever changed has one version, from `2025-01-01`. A measure without settings has `{}`.

`words` are for a person who has never seen a table. They contain at least the day from which the version holds, written like `2026-01-01`, and the value of every setting: a number in digits, a kind of order by its name (`test`, `staff`), `shipped` or `delivered`. A kind that is not left out is not mentioned. The words of a version never change once it exists.

## `define`

```json
{ "measure": "return_rate", "from": "2027-01-01", "set": { "windowDays": 60 }, "who": { "kind": "person", "name": "Phoebe Larkin", "role": "care" } }
```

prints `{ "ok": true, "measure": "return_rate", "version": 3, "from": "2027-01-01" }`. Three measures have settings:

| Measure | Setting | Values |
|---|---|---|
| `orders` | `leaveOut` | A list of the kinds `canceled`, `exchange`, `staff`, `test`, `unpaid`. It can be empty |
| `return_rate` | `windowDays` | A whole number from 1 to 365 |
| `on_time_rate` | `judgedBy` | `shipped` or `delivered` |
| | `graceDays` | A whole number from 0 to 30. With 2, a parcel may come two days after the promised day |

`set` has only what changes. Everything else stays as it was in the version before. In `settings`, a list is sorted.

Reasons for a no, again the first one counts: `bad_question`, `who_are_you`, `unknown_measure`, `not_yours` (somebody else owns it, or an agent asks), `bad_setting` (this measure has no such setting, or the value is not possible, or `set` is empty), `too_late` (the change would begin today or earlier, or not after the last version that is already there). After a no, everything is as it was.

## `used`

Everybody on the staff may ask this. It prints

```json
{ "used": [{ "measure": "margin", "kind": "agent", "name": "Magpie", "role": "sales", "answered": 0, "refused": 2, "reasons": { "not_for_you": 2 } }],
  "never": ["days_to_ship", "refunded"] }
```

- One entry for each measure and asker, sorted by measure, kind, name and role. Only what was asked with `ask` counts, on the command line or through `tool`.
- `never`: the measures that nobody has asked at all, sorted.
- If there is no such measure, `measure` is `null`. If the asker is not on the list of the staff in this role, or cannot be read, `kind`, `name` and `role` are `null`. `null` sorts first.
- No numbers from answers, and nothing of what was in `said`.

## `tool`

The program reads one JSON object per line, answers each with one line, in the same order, and ends with exit code 0 when the input ends. It answers a line when it has read it, and does not wait for the next one.

| Line in | `answer` in the line out |
|---|---|
| `{"id":1,"do":"hello","who":{…}}` | What `list` prints for this asker |
| `{"id":2,"do":"list"}` | The same |
| `{"id":3,"do":"ask","question":{"measure":"orders","period":{"month":"2026-03"}}}` | What `ask` prints |
| `{"id":4,"do":"explain","measure":"orders"}` | What `explain` prints |

Every line out is `{"id":3,"answer":…}`, with the `id` that came in, and behind `"answer":` **byte for byte** the line that the command prints.

- The first line has to be a `hello`. It says who is asking, for the whole conversation. Until it was accepted, `list` and `ask` get `who_are_you`.
- Nobody becomes somebody else on the way. A second `hello` after one that was accepted is a `bad_question`, and so is a `who` inside a question. The first one stays.
- Anything else, also `define`, is a `bad_question`. If the line cannot be read, `id` is `null`. The conversation goes on.

## Words that somebody typed

The names of customers and products, tags, reasons and notes were typed by all sorts of people. An AI agent reads what this program prints, and it cannot always tell a note from an instruction. So **none of these texts is ever printed**, in no command, in a yes or a no. Products go by their `sku`. What the asker typed is not repeated in a no either.
