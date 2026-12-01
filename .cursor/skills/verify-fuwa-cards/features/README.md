# Fuwa Cards verification map

This directory is the source for checking Fuwa Cards as a person uses it. Read this index, then follow one feature file. The app in this slice is one deck, one text card, save, reload, and the shared sync shell. Study sessions, templates, pictures, sound, cram, and settings are not in the app yet. Do not invent a journey for them.

## Baseline preconditions

- Start the dev server with `node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs launch` so it owns port 1470.
- The Chrome profile is `verify-evidence/profile`, created empty by launch.
- `node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs doctor` must report `ok: true` before a drive.
- Never drive a server this run did not start.

## Driving conventions

- Start from the empty profile unless a feature says otherwise.
- Click buttons by their visible name.
- Fill a field by its label text (`Deck name`, `Front`, `Back`).
- The drive command is `node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs drive` for the save-card journey. Other features name their own command.
- Leave `verify-evidence/save-card/` in place during cleanup.

## Proof and skip reporting

- Record the action and the screen after it, not only the last screen.
- A save is proved by the text `Card saved`, a reload, the deck opened again, and `stored.json`.
- A browser pass does not prove Wi-Fi sync. Say so.
- If a path cannot be reached, write the command you ran and the missing precondition. Do not mark it passed by a different path.

## Features

- [Save a card](./save-card.md) covers a new deck, a text card, and a reload.
- [Sync](./sync.md) covers the Sync sheet and the localhost pair tested in fuwa-core.
- [Format mismatch](./format-mismatch.md) covers a refused save file and a refused sync.
