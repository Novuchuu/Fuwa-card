<p align="center">
  <img src="docs/images/promo-header.jpg" alt="Fuwa Cards — local-first flashcards" width="900">
</p>

# Fuwa Cards

**A soft, simple flashcard app** in the [Fuwa](https://github.com/Novuchuu/fuwa-core) family — like Anki, without the wall of settings.

Organise decks in nested folders, study from **Today**, and answer with two buttons: **Again** and **Good**. Scheduling uses **FSRS** (the same algorithm Anki ships today), tuned for you automatically — no sliders to fiddle with.

Fuwa Cards is **local-first**: your library lives on your device. The app does not use accounts, ads, payments, or telemetry. Network access is only for **sync between your own devices** on the same Wi‑Fi (via shared **fuwa-core**), or for optional encrypted copies in a folder you choose (for example Google Drive — the cloud service moves files; Fuwa itself does not “phone home”).

<p align="center">
  <img src="docs/images/screenshot-home.png" alt="Home screen with Today and deck folders" width="280">
  &nbsp;
  <img src="docs/images/screenshot-study.png" alt="Study session showing a flashcard" width="280">
  &nbsp;
  <img src="docs/images/screenshot-deck.png" alt="Deck browse with cards listed" width="280">
</p>

## Install

Official builds ship from [GitHub Releases](https://github.com/Novuchuu/Fuwa-card/releases). Pick the latest **`vX.Y.Z`** tag.

| Platform | File | Notes |
|----------|------|--------|
| **Windows** | `fuwa-cards-<version>-setup.exe` | NSIS installer. Windows may warn about an unknown publisher — **More info → Run anyway** is expected for now. |
| **Android** | `fuwa-cards-<version>.apk` | Install the APK, then allow **local network** access when pairing or syncing on your home Wi‑Fi. |
| **Either** | `SHA256SUMS.txt` + `SHA256SUMS.txt.minisig` | Verify downloads; the minisign signature is checked against [`app/src-tauri/release.pub`](app/src-tauri/release.pub). |

The in-app updater (desktop and Android) uses the same signed checksums as the Release workflow.

### Linux (Nix)

With flakes enabled:

```bash
nix run github:Novuchuu/Fuwa-card#fuwa-cards
```

See [AGENTS.md](AGENTS.md#nix--linux) for `nix build`, NixOS / Home Manager modules, and fuwa-core flake inputs.

## Sync your devices

On **home Wi‑Fi**, pair two of your devices from **Sync** (QR code or six-digit code). Sync runs quietly in the background once paired; TCP **47325** and discovery **47326** are handled by fuwa-core.

<p align="center">
  <img src="docs/images/screenshot-sync.png" alt="Sync settings: Wi‑Fi pairing and optional away folder" width="320">
</p>

**Away folder (optional):** encrypt a copy into a folder you pick (Drive, a USB path, etc.) and unlock it on another device with your sync key. Handy when devices are not on the same network.

Screen-by-screen product notes: [docs/decisions.md](docs/decisions.md). UI mockups: [mockups/](mockups/README.md).

## What you can do today

- **Folders & decks** — nest as deep as you like; browse, search, and long-press to move, copy, or delete.
- **Today** — one tap to study what is due; **Stats** shows what is coming up.
- **Cards** — text, pictures, sound, cloze (`[[word]]` blanks), hints; drag-and-drop **templates** shared across decks.
- **Cram** — practise any cards without touching the schedule.
- **Import** — paste structured text (including AI-assisted prompts) onto a deck.
- **Planned later** — home-screen widgets and Anki `.apkg` import/export.

## Hack on it

Fuwa Cards shares UI, storage, and sync with [fuwa-core](https://github.com/Novuchuu/fuwa-core). Check out **both** repos side by side:

```
../fuwa-core/
Fuwa-card/    ← you are here
```

```bash
cd app
npm install
npm run dev          # http://localhost:1470
npm run verify       # types, tests, build, architecture guard
npm run tauri dev    # desktop shell + dev server
```

In the browser dev server, data is stored in `localStorage` under `fuwa-cards`. In the Tauri app, the same JSON is `state.json` in the app data directory.

Android release APKs need the Android SDK and a signing key **outside** this repository. There is no `signing/` folder here.

## Releasing

Maintainers ship through **Actions → Release** ([`release.yml`](.github/workflows/release.yml), `workflow_dispatch`). Start with **dry run** to verify signing; set **dry run** to `false` to publish. Details: [AGENTS.md — Release](AGENTS.md#release).

---

<p align="center"><sub>Made with mint and periwinkle · app id <code>app.fuwacards</code> · data format 7</sub></p>