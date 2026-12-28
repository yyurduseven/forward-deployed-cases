# Oddmeter booking

Booking software of Oddmeter Rehearsal Rooms: three houses, fourteen rooms, rented by the hour. Bands book on the web page, pay by card and get a code for the door.

## Run it

Node 24 or newer, nothing to install.

```
npm test
node src/cli.ts houses
node src/cli.ts slots canal-2 2026-11-20
node src/cli.ts report 2026-11
```

The command line reads the file in `ROOMS_DATA` (default `rooms.json`) and never changes it.

Everything but `src/cli.ts` and `src/file-store.ts` also runs in a browser.

## Who calls it

`createApp(options)` in `src/index.ts` hands out the functions below. The web page and the door system are separate programs that we can not change at the same time. **Names, arguments and answers have to stay as they are.** Adding something new is fine.

Times are house time, like `2026-11-20T19:00`. Money is in cents. When something is not possible the call throws a `BookingError` with a `code`.

Web page:

| Call | Answer |
| --- | --- |
| `listHouses()` | the houses with rooms, prices and hours, right away, no promise |
| `freeSlots(roomId, day)` | a list of starts, for example `2026-11-20T19:00`, from which one hour is free |
| `quote({ roomId, start, minutes, memberId? })` | `{ lines, totalCents }` |
| `book({ roomId, start, minutes, band, phone, memberId? })` | the booking and a `payUrl` |
| `getBooking(id)` | the booking, or `null` |
| `moveBooking(id, { roomId, start })` | the booking |
| `cancelBooking(id, 'band' or 'house')` | the booking |
| `addMember({ name, plan, validUntil })` | the member |
| `monthReport('2026-11')` | income and refunds by house |
| `cardEvent(event)` | nothing |

A booking looks like this: `{ id, houseId, roomId, start, end, status, priceCents, doorCode, refund }`.

Door system:

| Call | Answer |
| --- | --- |
| `checkDoor({ houseId, door, code })` | `{ open: true, bookingId }` or `{ open: false, reason }` |

`door` is `front` or a room id.

Timers, started by `startJobs(app)`: `releaseHolds()`, `runReminders()`, `retryRefunds()`. Each can also be called by hand. The metrics ask for `health()` once a minute.

Also used from outside: `MemoryStore`, `settableClock`, `reportAsText`, `BookingError`, and the options of `createApp`: `provider`, `messages`, `store`, `clock`, `settings`, `log`.

## The two services we use

**Card provider.** `createPayment` gives us an address where the band pays. After that we only hear from it through events, which the web page hands to `cardEvent`.

- An event has an `id`. If we do not answer within ten seconds it is sent again, and now and then it is sent again although we did answer. The `id` stays the same, `delivery` is new each time.
- Events can be minutes or hours late. `at` is the time when the money really moved.
- One booking is charged once at most.
- `refund` throws when the provider is down or says no. The same `key` twice moves the money once.

**Text gateway.** `send` comes back when the text is on its way. Normally that takes less than a second.

## Log and metrics

One JSON object per line, times in UTC. A call writes its line when it is over: `ms` is how long it took from start to end, `wait` is the part of it spent in line for a database session. `req` is the same for all lines of one call. Level `debug` is not kept.

The metrics have one row per minute, also in UTC. Columns that end in `_max` hold the highest value of that minute.

## Where is what

- `booking.ts` book, move, cancel, holds. Too long, I know.
- `availability.ts` free slots, and whether a room is free
- `payments.ts` card events and refunds
- `pricing.ts`, `members.ts` what it costs
- `doors.ts` codes
- `reminders.ts` texts to the bands
- `report.ts` the month for the owner
- `houses.ts`, `settings.ts` data and numbers
- `locks.ts`, `cache.ts`, `clock.ts`, `time.ts` the small tools
- `store.ts`, `file-store.ts` where it is kept
