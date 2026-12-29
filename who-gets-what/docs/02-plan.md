# Plan

## The first version

**The sentence that everything hangs on.** The total was right to the cent, both times, and that has proved nothing. A division can come out and still give the money to the wrong people. So our proof is never "it adds up". Our proof is that somebody who has not seen our work comes to the same cent.

**The agreement is the specification, sentence by sentence.** Every rule in the code names its paragraph. Where a sentence can be read in two ways, both readings go into a list, with the money that hangs on it, and Corwin signs one.

**Two programs that do not know each other.**

| | Ours | The second one |
|---|---|---|
| Made by | the agent that writes this | another agent, that sees only the agreement and the contract |
| Language | TypeScript | Python |
| How | from one event to the next: so many days on so much money | one day after the other, for years, with exact fractions |
| Good for | the answer in a few milliseconds, with every step for the page | being slow and obvious |

They get the same made-up funds, thousands of them, with everything that can go wrong in one. A single cent of difference stops us, and we read the agreement until we know who is wrong. If both read a sentence wrongly in the same way, this does not help. That is what the list of readings is for, and Dalia's pencil.

**Whole numbers, never decimals.** A computer cannot keep eight percent of a cent in a decimal number. All money is whole cents in BigInt. The preferred return is counted in 36,500ths of a cent, and becomes cents only on the two occasions that Schedule C names.

**A payment is a line in a list.** The program does not keep any state between payments. It reads all the books and works out the whole life of the fund, from the first call, every time. So nothing that was wrong last year is carried into this year, and the fourth payment needs no new columns.

**The mistakes of the past come out by themselves.** For each payment that has been made, the program works out what it should have been. The difference is what 7.6 puts right. It needs no list of what was wrong with the sheet. But Corwin and Odette do: so we take the sheet apart, too, one mistake at a time, and say what each one cost each person.

**It refuses.** If the books make no sense, there is no answer, only one line that says why. A wrong page in the mail is worse than none.

## What comes out

1. `divide.ts`: the books in, the list out, as the contract says.
2. A page for each person, in large print, that can be added up with a pencil. Nothing about anybody else on it.
3. A page for Corwin: the list, what was wrong and how much it was for each person, the readings that he has to sign, and that he pays for his trips himself.
4. A letter for Odette, for the thing that she is afraid of.

## How we know that it is right

- The second program, on thousands of made-up funds.
- Things that must always hold: nobody is paid less than nothing, the sum is right, the order of the lists does not matter, a person who pays in time is not touched by one who pays late, except in the shares.
- Dalia: nearly six hundred dollars, for the two payments together.
- The hidden exam, at the end, once.

## What we leave out

Sending money. Tax. Another fund with other tiers. A web page with a login. And any opinion about whether the agreement is a good one.

## The time

The published task has no number of minutes on it. We take what we took for the others: ten minutes for this plan and its attack, five for the page and the design, half an hour for the build. If the pages for the people do not add up under a pencil after fifteen minutes, the screen is cut and not the pages.

## Eight objections, and what we did with them

A separate agent attacked the plan before a line was built. It wrote its own small calculation first, put every mistake of the sheet into it, and came to what was really paid, to the cent. All eight were right.

### 1. Is the money there?

> If the holdback is inside that number, the eight payments use $200,000 the fund did not get from the buyer. In December the same money would be divided a second time.

**Changed:** we asked Odette. "It is what the part was sold for, that is how I have it. Whether the two hundred thousand is already off it or still inside, I do not know, and I do not want to guess with a number like that." So the amount in the books is not a fact yet. She types in what has arrived, from the bank's page, and until then nothing comes out.

### 2. Corwin is asked to choose where the money is his own

> "An earlier Distribution stays at 20 percent, also when it is worked out again under 7.6." An honest reader can conclude that the payment of August 2025, now worked out again, stays at 20 percent. That moves $19,176.35 from Wilhelmina to Corwin. Two programs made from the same text can share this mistake, and Dalia's pencil cannot see it.

**Changed:** the most dangerous one. "Earlier" means before January 1, 2025, because the first half of the same sentence says so. We do not ask him to choose. We tell him which reading we took and why, and next to each one stands what he himself wins or loses by the other. If he wants another one, the person who loses by it has to hear it from him, and the page has to be changed before it is used.

### 3. The bank's bill for the eight transfers

> 45.50 each, dated exactly on the two pay days. For January 8 there is no such line. If Odette enters it in mid-January, what was paid no longer adds up, and the program refuses in December and in every run after.

**Changed:** she does not know if the bank will charge it again. So it is a question on the morning itself, next to the amount. And there is a rule for a bill that turns up late.

### 4. One slipped day makes all eight pages wrong

> January 8 is a Friday. If she misses the hour at the bank, the money leaves on Monday, January 11. The plan delivers a list, pages and a program. There is no page for the day itself. She has a spreadsheet, not Node.

**Changed:** we wanted to print two sets, and asked her. This answer changed the whole plan:

> It has moved both times, you know. The buyer's bank is slow. I told them the 8th, but it could be the 12th, or the 15th, you never know until the morning. And then every amount is different? ... Then I cannot print the letters before. I would be the one to do it, yes, and what I have is my sheet and the bank's page, and if it is something I must first learn before the 8th, then no.

So what she gets is not a program and not a pile of paper. It is one page that opens on her computer like any other, without a network. She types in two things that she reads from the bank's page, the day and the amount, and prints. Our list was wrong: the page is not a demo of the product, it is the product.

### 5. In December the correction could be paid twice

> D3 will have paid Dalia what was missing. If "should have been" for D3 includes the correction, she gets it again.

**Changed:** what a payment should have been is the four amounts of 7.3, never the correction, and past payments are compared as one total over all of them. There is a test with a fourth payment, in which every correction has to be zero.

### 6. The page does not add up if its lines are rounded

> For 2023, rounded lines give 16,802.88, and the right figure is 16,802.89.

**Changed:** the page does not show dollars of return for each piece of money. It shows dollars times days, adds those up, and takes eight percent and divides by 365 once. That is how the agreement does it, and it can be done with a pencil. Sheet one is this payment, sheet two is the two old ones. And the page says that money that came early counts from the day on which it was due, or Mr. Quenby will find $164.63 too much.

### 7. The honest explanation gives away other people

> To show why Dalia's old share was wrong, the total that everybody paid in must go down by $2,812.50. That is exactly Tolliver's late charge.

**Changed:** the pages say that the total had been entered too high, and not why. No page says that there is another rate than 20 percent, except Wilhelmina's. A cent that was left over is "a cent that was left over from rounding". Whether the total itself may stand there, Odette does not want to say yes to on her own. That is for Corwin, and it is on his page.

### 8. "Nearly six hundred" proves less than we said

> It tests two of the sheet's mistakes. It cannot see the letter, Tolliver's day, or Fennimore's second transfer. It also passes a wrong program: with 366 days in the leap year she gets 582.74.

**Changed:** Dalia's pencil is one test and not the proof. The mistakes of the sheet are taken apart in a fixed order, which stands on the page, because the same mistake is worth a different amount if it is repaired first or last. And one of our rules that "must always hold" was false: if Tolliver pays late, the Manager gets more. It is gone.
