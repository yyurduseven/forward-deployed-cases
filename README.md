# Forward deployed cases

Customer problems, worked from the first question to the last hard one. Every case goes through the same ten timed steps, and every case can be tried in a browser.

| Case | What it is about |
|---|---|
| [Has she had her money?](refunds/) | Refunds for orders that came late, or never came |
| [Why did the number drop?](falling-number/) | An automated support agent that needs people more often, and a cause under seal |
| [Read the whole conversation](long-conversation/) | Fourteen months of messages, fetched page by page and put on one card, with a sealed exam |
| [You own this code now](inherited-code/) | Inherited code with nine sealed faults, a change to review, and a Friday evening on which no door opened |
| [Who lands next?](airport/) | The tower of a busy airport with two crossing runways, dead radios and a person who has to say yes. A task that Canva published |
| [Run it later, run it once](run-once/) | A scheduler for a boarding house of old, sick animals, where a second dose of insulin kills. A task that Eightfold published |
| [Who gets what?](who-gets-what/) | A fund that has paid eight people wrongly, twice, with a total that was right to the cent. And a real change that went live. A task that AngelList published |
| [After you. No, after you.](warehouse-robots/) | Twelve robots in one hall, on a map that changes while they drive. Boxes, dead radios, and a push with the hip |

Two more come from real work, done with a team for a company that is not named here. Nothing of that is in this repository. These are the same two problems once more from nothing, with the ten steps and with made-up companies.

| Case | What it is about |
|---|---|
| [Which box should it go in?](which-box/) | Two boxes for every bird bath, and a rule on one page with the money, the doubt and a name under it |
| [The same number for everyone](same-number/) | One question, three right answers, and one door for people and their AI agents |

## Who did what

Yunus Yurduseven set the process, the time box and the bar for what counts as done.

An AI coding agent asked the questions, wrote the plan, the code, the tests and the defense. Other agents played the customer, attacked the plan, and reviewed code they had never seen. The commits name the agent as the author.

## The ten steps

1. **Ask** the customer before designing anything.
2. **Plan**, and let a second agent attack the plan.
3. **One page** that the customer could sign.
4. **Design** the data, and list where it can break.
5. **Build** inside a time box, and decide halfway: carry on, or cut.
6. **Test**, then test the tests.
7. **Break and fix.**
8. **Review** by an agent that has never seen the code.
9. **Ship** it where anyone can try it, with the list of reasons it is not production.
10. **Defend** it in writing.

[flow.json](flow.json) says what each step leaves behind and whose published idea it borrows. An empty one-page plan is in [template/one-page-plan.md](template/one-page-plan.md).

## Rules

- **Minutes are measured.** `tools/clock.ts` writes the system clock into `timings.jsonl` in the folder of the case. It has no way to enter a time by hand. Waiting and second rounds stay in the log.
- **Faults are real.** If nothing broke, the case says so.
- **All data is made up.** So are the customers.
- **No model is called when you run this.** Where a case needs an agent, it uses recorded or simulated answers and says so.

## Run it

Node 24 or newer.

```sh
cd refunds && npm start          # the other folders work the same way
```

To check everything in the repository, with the types: `npm install && npm run check`.
