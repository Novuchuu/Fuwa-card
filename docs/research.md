# Research: how to schedule cards

## Which scheduler: FSRS

FSRS (Free Spaced Repetition Scheduler) is the scheduler Anki now ships. It predicts how likely you are to remember each card and shows the card again just before that drops below a target.

- The [open-spaced-repetition benchmark](https://expertium.github.io/Benchmark.html) covers about 10,000 Anki users and about 350 million reviews. FSRS-6 predicted memory better than Anki's old SM-2 for **99.6%** of those users.
- **Plan for Fuwa Cards:**
  - Start on FSRS's default parameters.
  - Use a fixed 90% target, meaning cards come back when you'd still remember them 9 times out of 10.
  - Once there's enough review history, re-tune the parameters on the device without saying anything.
  - Show no settings.
- **Libraries:** [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) for scheduling, and [fsrs-rs](https://github.com/open-spaced-repetition/fsrs-rs) for re-tuning.

## How many buttons: two

- Expertium's analyses of Anki data found no evidence that four buttons (Again, Hard, Good, Easy) beat two. People who only press Again and Good were predicted at least as well.
- The Anki FAQ says FSRS may even be more accurate with just Again and Good.
- Decision: two buttons, **Again** and **Good**.

## New cards a day: 10

- The Anki docs say that adding 20 new cards a day steadily leads to about 200 reviews a day, roughly 10 times as many.
- The default is 10 new cards a day, with no cap on reviews.
- New cards pause while overdue reviews pile up, as the Anki docs recommend during a backlog.

## Cram

Cram lets you review any cards for practice. It never changes the schedule, so cramming can't spoil FSRS's predictions.
