# Design

## The data: the books, and nothing else

There is no record of balances. No "return owed to Dalia at the end of 2024" that somebody typed or that a program stored. There are only things that happened: a call, a transfer, a bill, a payment. Everything else is worked out from them, from the first day, every time.

That costs a few milliseconds. For that, no old mistake can live on in a number that everybody takes for a fact. In the sheet it did: the return of 2023 sat in a cell, and the formula for 2025 forgot it.

## One account for each person

The agreement treats every person apart from every other (7.3). So does the program. An account has three amounts:

| Amount | Grows by | Shrinks by |
|---|---|---|
| **capital**, not yet returned | a contribution, on the day on which it counts | 7.3(a) |
| **old return**, from the years before | the return of the year, at the close of December 31 | 7.3(b), first |
| **new return**, of this year | the days that go by | 7.3(b), after that |

Each day earns on capital plus old return, at eight percent through 365. The program does not go through the days. It goes from one thing that happens to the next, and takes days times cents as one whole number. Only at the close of a year and on the day of a payment is that number divided by 36,500, once for the person, rounded down. Those are the two occasions of Schedule C.

**What happens on one day, in this order:** what was earned until the evening before is rounded, if it is the day of a payment; new money counts; the payment is made; the day earns on what is there now; if it is a December 31, the year is closed.

## From the sale to the list

1. **What is divided** (7.1): the proceeds, less the bills that wait for a sale and are not the Manager's own.
2. **Shares** (7.2): by what each has paid in, the Manager included. Cents that are left go to investors only, the largest first.
3. **Three tiers** (7.3) for each person: capital, return, profit. The Manager's fifth comes out of the profit only.
4. **The past** (7.6): 1 to 3 again for every payment that was made. What it should have been, less what it was, all payments as one total. What 7.6 has put right before never counts as "should have been".
5. **What can be taken:** nobody falls below zero. What cannot be taken now stays open.

## Files

| File | Does |
|---|---|
| `money.ts` | splits an amount by weights, hands out the last cents |
| `days.ts` | days as numbers. Refuses February 30 |
| `books.ts` | reads the file, and says no |
| `account.ts` | one person, from the first transfer to today, with every step kept for the page |
| `divide.ts` | the five steps above |
| `sheet.ts` | the mistakes of the sheet, one at a time |
| `letter.ts` | the steps of one person as lines for a pencil |
| `corwin.ts` | what the man who signs has to know |
| `page.ts` | makes the one file for Odette |
| `main.ts` | the command of the contract |

The page in the browser uses the same files as the command.

## Odette's page

One file, no network, no installation. Two fields that she reads from the bank's page: the day, and what has arrived. One question: did the bank charge for the transfers? Below, the list. A click on a name shows the page of that person as it will be printed.

**The pencil decides how a page looks.** It never shows a rounded amount that is used again below. For the return it shows dollars times days, one line for each stretch in which nothing changed, one sum, and then a single division. The reader needs a pencil and patience, and no trust.

## The second program

`second/divide.py`, written by another agent that saw the agreement and the contract and none of this. It goes through the calendar day by day, with exact fractions. A test makes thousands of small, nasty funds and compares every cent of both.
