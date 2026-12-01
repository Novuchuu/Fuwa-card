# Fuwa Cards

A soft, simple flashcard app in the Fuwa family. It is like Anki, but without the complexity and the pile of settings.

**Status:** planning. There's no app code yet. This repo holds the plan, the research and the screen mockups.

- What's decided, screen by screen: [docs/decisions.md](docs/decisions.md)
- Research on how to schedule cards: [docs/research.md](docs/research.md)
- Mockups (live canvases, source files and PNGs): [mockups/](mockups/README.md)

## The idea in short

- Cards can hold text, pictures and sound.
- Decks live in folders, nested as deep as you like.
- Studying uses **FSRS**, the scheduler Anki now ships, with no settings to tune. You answer with two buttons, **Again** and **Good**.
- **Cram** reviews any cards you pick for practice only. It never changes the schedule.
- Cards are built from **templates**: named parts (text, picture, sound) that you place anywhere on the card.
- Type `[[word]]` in any text to turn that word into a blank you type the answer to.
- Sync is device to device over the same Wi-Fi, using fuwa-core. There are no accounts, no tracking, no ads and no payments.
- It doesn't tie into the other Fuwa apps.
- Anki `.apkg` import and export are planned, but later.

## Built on

[fuwa-core](https://github.com/Novuchuu/fuwa-core) provides the shared look, the sync and the What's new card.
