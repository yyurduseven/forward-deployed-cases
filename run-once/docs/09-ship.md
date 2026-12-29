# Ship

You can try it above. Drag the second in which the power goes. The part that decides is the one of the real program. The machines and the disk are played, and nothing is sent anywhere.

Before it went out, we looked at the screen once more, with our own eyes and not with a test. An hour and five minutes after the shot, the question still said: "If you say no, the machine gives it right away." It would not have. It was too late, and the program knew that. Only its words did not. That sentence was in the real program, not in the played one. Now the question says what a "no" does at this minute, and a test holds it to that.

The real one runs on any computer with Node 24 and a shell:

```sh
npm run night      # a busy night in a minute and a half
npm run house      # the scheduler
npm run bell       # the bell, on another screen
```

After a power cut nobody types that. So both go into the list of things that the computer starts by itself, `crontab -e`:

```
* * * * *  cd /home/house/run-once && npm run -s house
@reboot    cd /home/house/run-once && npm run -s bell
```

(It wants the full path of `npm`.) The first line starts the scheduler every minute. If there is one at work already, the new one sees it and leaves. That is what the lock is for.

## I would not give it the insulin yet

Lamps, water, texts and invoices: next week. Food: after a month. Insulin: not before all of this.

1. **A month in which people do it.** With `HOUSE_BY_HAND=dispenser` the machine is never started. The bell rings at seven, somebody gives the shot and says so. Every evening we compare with the paper. One wrong line, and the month begins again.
2. **A dispenser that can be asked.** The feeder knows if the bowl was filled. The dispenser drops a cap into a drawer that somebody empties at eight. If the machine itself could say "yes, at 7:00:06", nearly every question on this page would be gone. That is worth more than all our code, and it is the first thing that I would ask its maker for.
3. **A battery.** Five minutes of power for this computer, and most cuts never happen.
4. **Somebody who is awake.** The bell rings by a bed. If nobody comes, it goes on ringing for twelve hours, and the shot stays where it is. That is what Mags wants. A second phone number would be better.

## What stays open

- **One computer.** If it dies, the bell says nothing, because it is on the same one. The bell belongs on another machine, and that means a way to ask over the network. Not built.
- **We believe people.** If Dale says no and there was a cap, there will be two. The list writes down who said it. It cannot look into the drawer.
- **Nobody has to log in.** Whoever can type into this computer can say anything. In that kitchen that is the same as today, with a pen.
- **Only this one Mac.** Linux is written into it, and tried with a stand-in for its `ps`, but nobody has run it there.
- **Two animals with one name.** Good-bye to Pepper the dog stops Pepper the cat as well. It says so, and that is all.
- **An old copy of the diary** must never be put back without the paper next to it.
- **A real power cut** we have only played. We told the database to be careful, and read its manual. We have not pulled a plug.

**The way back:** the paper list stays on the fridge, and everybody keeps ticking. If the two disagree, the paper is right.

## After it was live

Another agent looked at pictures of the page, as somebody who sees it for the first time. It found six things, and all six were right.

- **The table did not agree with the sentence below it.** Mags has given the shot by hand, the power comes back, and the two lists that do not ask give another one. The sentence said so. The table still said "one shot". Now it says two.
- **The question said "nobody was at work".** It meant the scheduler. Somebody who reads that at seven in the morning, with Mags next to them, thinks of people. Now it says that the scheduler was not running, on the page and in the program.
- The question asks for "by-hand", and no button had that word on it.
- The drawer could be opened again after somebody had looked into it, and stood there like a fourth answer.
- On a phone, "Ours" was as pale as the other two.
- On the line of minutes, the short steps ran into one black spot.

## For whoever comes after us

If you change a rule of the house, there is one line for each machine in `policy.ts`. If you add a wish, put it into the pretended nights, together with all the others. That is the mistake that we made.
