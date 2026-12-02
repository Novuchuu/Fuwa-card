---
name: verify-fuwa-cards
description: Drive Fuwa Cards in the browser dev server and prove a deck and a text card survive a reload. Use when changing save, load, the home screen, or the card form.
---

# Verify Fuwa Cards

Fuwa Cards is a SvelteKit page plus a Tauri shell. The check below drives the dev server at `http://127.0.0.1:1470`, which is the same page the desktop app loads. In that server, saves go to `localStorage` key `fuwa-cards` inside an empty Chrome profile. In the Tauri app, the same JSON goes to `state.json` through `fuwa_core::state`. This skill does not open the Tauri window.

The helper is `.cursor/skills/verify-fuwa-cards/scripts/verify.mjs`. Run it from the repo root. It uses `puppeteer-core` from `app/node_modules` and `/usr/bin/google-chrome`.

## Launch

```
cd app && npm install
node ../.cursor/skills/verify-fuwa-cards/scripts/verify.mjs launch
```

`launch` deletes `verify-evidence/profile`, starts `npm run dev` in `app/`, and waits until `http://127.0.0.1:1470/` returns. Ready means the HTML contains the app, not merely that the process exists. The log is `verify-evidence/dev.log`. The pid is `verify-evidence/run.json`.

Do not point this at a dev server you did not start. Port 1470 is reserved for this app (`strictPort`).

## Doctor

```
node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs doctor
```

Doctor exits 0 only when the pid from `run.json` is alive, the page returns HTTP 200 with the text `Fuwa Cards`, and the Chrome profile path is `verify-evidence/profile`. Run doctor before a drive when something looks wrong.

## Drive

```
node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs drive
```

`drive` opens the profile from `run.json` and runs the save-card journey in [features/save-card.md](features/save-card.md). It clicks **Add**, **Deck**, **Save deck**, **New card**, and **Save card**, then reloads and opens the deck again. It waits for the status text `Card saved` before reload, because the write finishes before that text appears.

## Evidence

Proof files stay in `verify-evidence/save-card/`:

- `new-deck.png` and `new-card.png` show the form before save.
- `before-reload.png` and `before-reload.txt` show the card on the deck.
- `after-reload.png` and `after-reload.txt` show the same card after a reload and reopening the deck.
- `stored.json` is the `fuwa-cards` localStorage value after reload.
- `report.json` has `ok: true` only when the stored deck is `Animals` and the stored card is front `cat`, back `a small animal`, and the stored text did not change across the reload.

A green report with only the final screenshot is not enough. The before file has to show the save, and `stored.json` has to match the screen.

This run does not touch the network beyond `127.0.0.1:1470`. It does not open TCP 47325. Localhost sync and a format mismatch on the wire are fuwa-core tests, listed in the feature map. They are not proved by this browser drive.

## Cleanup

```
node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs cleanup
```

Cleanup sends `SIGTERM` to the process group of the pid in `run.json`, then deletes `verify-evidence/profile` and `run.json`. It leaves `verify-evidence/save-card/`. After cleanup, confirm `verify-evidence/save-card/report.json` is still there.

Kill that pid only. Do not kill every `node` or `vite` process.

## Helpers

The only helper is `scripts/verify.mjs`. Invoke it as shown above. `launch`, `doctor`, `drive`, and `cleanup` are the four commands.
