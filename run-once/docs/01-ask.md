# Ask

The task as it was published: design, code and demo a small prototype in sixty minutes, for example a task scheduler.

A separate agent built the house first: seven machines that sometimes fail, a [contract](../world/contract.md) that says how the house talks to any scheduler, and a page of [rules](../world/rules.md). It also hid an exam. Then we talked to the woman who runs the house.

## The opening message

> Mags Tolliver, I run Wrenfield House. Eleven to fifteen animals depending on the month, most of them old, three or four on insulin, and what I've got is a paper list on the fridge and an alarm on my phone. I called because one morning in February that wasn't enough, and I want something that does things at the right time and not twice.

## Eleven questions, and what each answer changed

### 1. Tell me about the morning that made you call.

> At 6:58 the power went. At 7:04 it came back, but the shot machine has its own battery and my phone had died and started up again, so the alarm rang a second time, or for the first time, nobody knows. No tick on the paper, Dale alone in the kitchen, and he thought better safe than sorry and pressed the button for Biscuit, who's a beagle, thirteen. By 8:30 Biscuit was shaking and couldn't stand. He lived, but he hasn't been quite right since. What still bothers me isn't that the machine made a mistake, it's that Dale stood there with nobody to ask, and guessed.

**Changed:** the hard minute is not 7:00. It is the minute after something broke, when nobody knows whether it happened. We design that one first.

### 2. Nobody can tell you whether it happened. What do you do?

> Biscuit's insulin: I go to the little drawer under the dispenser, because the used cap drops in there, with the hour on it. If I still can't tell, then nobody gives it. One missed shot is a bad day, two shots is a dead dog. The food: can't you see if the bowl was filled? The thing knows. The lamp: set it how it should be now. The text to the owner: send it again, I'll take the blushing. But not five times. The invoice: once. Teddy Marsh got two in October and he still brings it up.

**Changed:** five kinds of things, five answers. "Exactly once" is not one rule for the whole house.

### 3. Which of these things depend on each other?

> Food and insulin, Lord, yes. Not on an empty stomach: if he hasn't eaten he doesn't get it, that's as bad as two. So if the bowl didn't go down, the shot stops right there and somebody comes and tells me.

**Changed:** nothing of this is in the rules of the house. A shot can wait for a bowl, and somebody has to be told.

### 4. The bowl comes late, at 7:25. Does he get his shot then?

> He's eaten it? Then yes, we're inside the hour. A bowl on the floor isn't a dog with something in his stomach. Ten past eight is too late. So nobody gives it, and you tell me.

**Changed:** after a late bowl the shot waits as long as it does on a normal day. If that would be more than an hour late, it is not given.

### 5. Who is there at three in the morning, and what would wake them?

> Mostly me, and I'm asleep, I hope. If it only writes it somewhere, I'll read it with my coffee. There's a bell by the bed, and that I'll hear. But that's for insulin, and for a door that's standing open at night, and nothing else. Ring it for nonsense twice and I pull the plug on it.

**Changed:** two channels. Almost everything is written down. The bell is for two things.

### 6. What do people do by hand, past the machines?

> All the time. If I'm up at quarter to seven and he's eaten, I give it and go back to bed. Then the machine has to leave out that one, and only that one, he still gets his evening shot.

**Changed:** the machine is not the only one who acts. A person can say "done by hand" for one time.

### 7. And if you tell it at 7:01, when it is already at it?

> Then stop if it can still stop. If it can't, or doesn't know, don't give me a green tick, tell me straight that he may have had two, because then I need the syrup and the vet and not a nice picture.

**Changed:** there is a sixth thing to say, and it is the worst one: "may have had two".

### 8. The thing asks. Who may answer, and what must the question say?

> We're both in that kitchen between quarter to and quarter past, and we both think the other one did it. So whoever looks first answers, and that counts, and the other one has to see that it's been answered and by whom. "Biscuit, seven this morning, did he get it? Look in the little drawer under the dispenser for a cap with a seven on it." And ask it right away, because Dale empties that drawer at eight.

**Changed:** a question has a name, an hour and a place to look. And the question is not worth much after eight.

### 9. What changes from one day to the next?

> Doses, every other week. I don't want there to be a minute where he's got neither the old one nor the new one. And they go. Pepper went on a Thursday, and Friday morning his people got a text that he'd had a good night. I'd crossed out the insulin and the lamp, and I forgot the text, so when one goes I want everything for him to stop with one move.

**Changed:** every job says for which animal it is. Changing a dose is one move, and so is good-bye. An open question about an animal that is gone stops, too, and stays "nobody knew".

### 10. The house was dark for five hours. What must not happen when it is on again?

> A shot because a clock woke up confused, that's Biscuit all over again. And no late texts: after nine nobody hears from me unless their animal is dying, and they know that. So if "Juniper ate all her supper" goes out at two in the morning, that woman is in her car. That one waits till eight.

**Changed:** the rules say that a late text goes out within five minutes. Mags says that at night it does not. A text can have quiet hours.

### 11. What would make you throw it out?

> A green tick that isn't true. Then I'd rather have the paper. Or if it asks me about everything. And if it ever decides about insulin on its own because I took too long to answer, it's out the same day. But here's one back at you: you haven't told me what you can't promise. Don't say it can't happen, my phone was never going to fail either.

**Changed:** our page to her begins with what we cannot promise.
