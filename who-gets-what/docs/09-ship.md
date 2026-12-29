# Ship

Two things ship here. The page goes to Odette. And the second half of the published task is a real change in something that people use, live, and not a plan for one.

## The page for Odette

**What she gets:** one file. It opens with a double click, without a network and without an installation. `node src/page.ts` makes it.

**This week**

- Corwin gets his page, with the planned numbers. His answers to the three questions come back in writing. If one of them is not what stands on the page, she does not use it on Friday. She calls us.
- One hour of a lawyer for the first sentence on it. $19,176.35 hangs on the word "earlier".
- A rehearsal on her own computer and her own printer, with the planned numbers: all nine printed, looked at, and thrown away. Without "Keep". We have looked at the paper only as pictures.

**The morning, in six lines**

1. Open the bank's page and the file next to each other.
2. Type the day and the amount from the bank's page, with its cents. If the bank has charged for the transfers, press that button.
3. If the page asks something, look at the bank's page again. It does not print before that.
4. Print one person after the other. Corwin's page comes first, and he signs it. Only then the money leaves.
5. Type the eight amounts at the bank, and compare them with the list, line by line.
6. When the bank's page shows them exactly like that, keep the payment in the books. The file that is saved then is the one for December.

(This is how it stands after step 10. The first version had five lines, and three of them were wrong.)

**If it goes wrong:** nothing has been sent anywhere, and nothing is stored on that page. She closes it and opens it again. If the numbers look strange, a day later is only a day later. She said so herself.

**What we would look at afterward:** does Dalia's pencil come to the same amount? That is the only measure we have, and it is a good one.

## A letter

In step 1 Odette said that she would sooner lose the job than have to write this letter. Each page says what was wrong by itself now. But one person had asked, and nobody had answered.

> Dear Dalia,
>
> You wrote that the mistake was surely yours. It was not. You did both payments again with a pencil, and you were right. We were not.
>
> For the two payments together you got $593.13 too little. Two things were wrong. The total of what everybody has paid in had been typed in too high, so your share was too small. And from the third year on, part of the return of the years before had been forgotten.
>
> You get it on January 8, together with the new payment. With these pages you can work out all three payments yourself, and I would be glad if you did. If you find something, please write to me at once. You do not make a fuss.
>
> I should have answered you the first time I read your letter. I read it four times.
>
> Odette Brannigan

She can change every word of it. That she had read it four times she told us herself.

## The real change

The published task ends with a change in the company's own product. We have no such product. But there is a website that people really read, the one on which these cases stand. So a separate agent that had never seen it got the address, ten minutes and a phone: look at this person's work, and tell us where you get stuck. It knew nothing about the code.

It came back with eight places. We took the two that belong together:

- **"The best I could send was `#review`."** It wanted to send one passage to a colleague. The passages on a case page are closed until somebody opens them, and none of them had an address.
- **"The printout has the questions and not the answers."** Forty rows, and all of them were printed closed.

**First we measured, on the live site, before anything was touched.** That showed two more mistakes, which nobody had seen, the reader included. When a row is opened, everything below it moves down, and the drawing on the left stayed where it was, up to 430 pixels off. And all ten steps came out of the printer in pale gray, because on the screen they get their color only when somebody scrolls to them.

| On a phone, in the first case | Before | After, on the live site |
|---|---|---|
| Send an open passage to somebody | closed, about nine screens further down | open, at the top of the screen |
| Ten rows open, and the page is loaded again | all closed, 3,221 pixels away | all open, 1 pixel away |
| The drawing, after a row was opened | 430 pixels off | 0 |
| Answers on paper | 0 of 39 | 39 of 39 |
| Steps in pale gray on paper | 10 of 10 | none |

**Three minutes** from the first measurement to the last one on the live site. It is 62 new lines.

**What we nearly broke.** The site counts its visitors. The counter also counts when an address changes, and now an address changed with every row. One reader with ten open rows would have been many visits. No test looks at that. We saw it only because the counter complained in the log of our test browser. Now it is told not to do that, and one reader is one visit.

**The other six places** went live seven minutes later, checked with the reader's own list: "one tap from the first screen", "the first yes is on the screen and nothing moves at 1440". The reader wrote those checks before it knew what we would do.

**If it had gone wrong:** the version from before is one command away. We did not need it.
