# Data dictionary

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
