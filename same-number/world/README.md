# Grackle & Gable

Homes for birds: houses, feeders, baths and a few extras, such as a doorbell for owls. Two shops: one online, and one in a barn in Lower Perch, Idaho. A dozen people. They have good questions, and three answers to each.

This folder holds two years of their tables, their old reports, what they have decided about their numbers, and how a program has to answer. The company, its birds and everybody in it are made up.

| File | What it is |
|---|---|
| [decisions.md](decisions.md) | What the company has decided about its thirteen measures: what counts, from which day, who may see it. It wins over everything else |
| [contract.md](contract.md) | How a solution is asked and what it prints: the commands, an answer, a no, the tool for agents |
| [types.ts](types.ts) | The shapes of all this |
| [meetings.md](meetings.md) | Notes from three meetings |
| [reports/](reports/) | The same month, as three departments have reported it |
| [data/](data/) | The tables, as they were copied one evening in December 2026 |
| [example/](example/) | A very small folder of tables, with questions and their right answers |
| [try-example.ts](try-example.ts) | Asks a solution the questions of the example and shows what is different |
| [three-answers.ts](three-answers.ts) | The program to beat. It answers in the way of the department that asks |

## Try it

Node 24 or newer, nothing to install. From the folder above this one:

```sh
node world/three-answers.ts ask '{"measure":"orders","period":{"month":"2026-11"},"who":{"kind":"person","name":"Wren Abernathy","role":"sales"}}'
node world/try-example.ts world/three-answers.ts      # what a wrong solution looks like
node world/try-example.ts path/to/solution.ts
node --test "world/test/*.test.ts"
```

## The tables

They come from five programs that have never met: the online shop, the till in the barn, the carrier, the returns desk and the bookkeeping. Each writes in its own way. Fields that can hold commas or new lines stand in quotes.

**Rows that were written again.** Orders, payments, refunds, returns and parcels have a `written_at`. When something changes or was wrong, the program writes the whole row again, with the same id and a later `written_at`. The last one written counts. The rows do not stand in any particular order.

| Table | Columns | Who writes it |
|---|---|---|
| `orders.csv` | `order_id`, `shop`, `customer_id` (empty for a walk-in), `placed_at`, `canceled_at`, `promised_on` (the day we promised, empty if it was carried home), `replaces` (the order that this one is an exchange for), `tags` (with bars between them), `discount` (on the whole order), `shipping`, `tax`, `total`, `note`, `written_at` | The online shop and the till. Moments are in UTC. The till writes dollar signs, and commas in thousands |
| `order_lines.csv` | `order_id`, `line_no`, `sku`, `quantity`, `unit_price`, `discount` (on the whole line) | The same two |
| `payments.csv` | `payment_id`, `order_id`, `at`, `amount`, `state` (`ok`, `failed`), `written_at` | The bookkeeping. UTC |
| `refunds.csv` | `refund_id`, `order_id`, `line_no` (empty for the whole order), `goods`, `shipping`, `tax`, `state` (`pending`, `paid`, `failed`), `at` (when it was paid, or tried), `reason`, `written_at` | The bookkeeping. UTC |
| `returns.csv` | `return_id`, `order_id`, `line_no`, `quantity`, `reason`, `comment`, `asked_at`, `received_at` (empty until it is here), `desk`, `outcome` (`refund`, `exchange`), `written_at` | The returns desk, on an old computer. `asked_at` and `received_at` are what the clock on the wall says. `written_at` is in UTC |
| `shipments.jsonl` | `parcel`, `order`, `state` (`ok`, `void`), `shipped`, `delivered` (`null` until it is there), `note`, `written_at` | The carrier. The moments say their distance from UTC, which depends on where the scanner was |
| `customers.csv` | `customer_id`, `name`, `email`, `since`, `same_as` (care has noticed that this is the same person as another row), `note` | The online shop, the till and care |
| `products.csv` | `sku`, `name`, `type`, `pieces` (in one box), `list_price` | Typed by hand. Capitals and blanks in `type` mean nothing |
| `product_costs.csv` | `sku`, `from`, `cost` | The bookkeeping. What one box costs us, from this day on until the next one |
| `staff.csv` | `staff_id`, `kind` (`person`, `agent`), `name`, `role`, `email`, `from`, `to` (the last day, empty if there is none), `works_for` (for an agent, the `staff_id` of its person) | The office. Somebody who changes the role gets another row with the same `staff_id` |
| `export.json` | `company`, `zone`, `takenAt`, `recordsFrom`, `missing` | The copy itself: when it was taken, and which days of a table did not arrive |
