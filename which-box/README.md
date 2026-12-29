# Which box should it go in?

A bird bath can go out in two boxes. One costs less to send, the other one brings fewer complaints. Every Monday somebody holds up a photo, and everybody changes their mind.

This makes one rule out of a year of untidy exports: one line for each of seven sizes, with the reason, the money and the doubt in it, and a name under it. And then it looks at every invoice, whether the workshops packed the way the rule says, and turns 84 accusations into seven questions.

The problem comes from real work, done with a team, for a company that is not named here. Nothing of that is in this folder. This is the same problem once more from nothing, with ten steps. The company is made up: Dunkworth & Daughter, bird baths of enameled iron.

A separate agent made up the company and a year of its exports, and hid an exam under a seal before the work began ([data/seal.json](data/seal.json)).

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start             # opens the screen: seven sizes and one line. The rule of the next two is in data/what-if.json
npm run page          # the page that somebody signs
npm run questions     # what to ask the workshops when an invoice has come
npm run card          # the card for Monday
npm run decide        # the same as JSON, as the contract wants it
node src/page.ts rule world/data world/settings.json 2027-03-29 "Marguerite Oduya" 2027-03-08 10
                      # the signed page as a rule, with one bath in ten in the other box on purpose
npm test              # about two minutes. The slow one counts if nine of ten are nine of ten
npm run sealed        # the exam that was under the seal, see step 10
npm run mutants       # breaks the code on purpose, 94 times. Takes long
```

Four numbers in [world/settings.json](world/settings.json) are the only things that anybody has to change: what a hurt bath costs, how many days a report counts, how sure is sure, and how many baths are enough.

## What is where

| Folder | |
|---|---|
| `world/` | the company as we got it: a year of exports from six sources, what it has decided, the contract, and the simple way as a program to beat |
| `src/` | ours. `words.ts` is every sentence that a customer wrote, and what it means. `parcels.ts` makes one line for each parcel. `compare.ts` packs the same baths in both boxes, in thought. `rule.ts` decides and checks. `says.ts` is every sentence that people read |
| `test/` | fifteen worlds in which the truth is known, the same comparison without a model, and each sentence of the page against numbers made by hand |
| `demo/` | the screen |
| `sealed/` | what was under the seal: the exam, a solution that passes, the page of the customer, and the truth. Only paths of our computer were made shorter after it was opened, so the hashes in `data/seal.json` belong to the files before that |

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): twelve questions to the woman who has to sign |
| 2 | [Plan](docs/02-plan.md): nobody chose the boxes by chance |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md): is it ninety percent if we say ninety percent? |
| 6 | [Test](docs/06-test.md): the same question with a pencil |
| 7 | [Break and fix](docs/07-break.md): an empty list is a perfect year |
| 8 | [Review](docs/08-review.md): "I would not let her sign yet" |
| 9 | [Ship](docs/09-ship.md): the rule kills what it lives from |
| 10 | [Defend](docs/10-defend.md): the sealed exam and the hard questions |

The minutes are in [timings.jsonl](timings.jsonl).
