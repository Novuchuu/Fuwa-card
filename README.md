# Fuwa Cards

A soft, simple flashcard app in the Fuwa family. It is like Anki, but without the complexity and the pile of settings.

**Status:** folders hold decks, nested as deep as you like. You can study from Today, search a deck, and hold a tile or a card to move, copy, or delete it. Again and Good schedule the card. Templates, pictures, sound, cram, widgets and Anki are still only in the plan. Sync uses fuwa-core on ports 47325 and 47326.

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

[fuwa-core](https://github.com/Novuchuu/fuwa-core) provides the shared look, the save file and the Wi-Fi sync. This repo sits next to it (`Fuwa-card` and `fuwa-core`).

- Page alias `@fuwa/core` points at `../../fuwa-core/src`.
- Native crate `fuwa-core` points at `../../../fuwa-core/rust`.
- App id `app.fuwacards`. Dev server `http://localhost:1470`. Pairing scheme `fuwacards`. Data format 6, on fuwa-core 0.11.1. TCP 47325, discovery 47326.
- Windows, Android, and **Linux (Nix flake)** are supported targets. This slice does not ship a settings screen or an account.

## Working on it

```
cd app
npm install
npm run dev          # http://localhost:1470
npm run verify       # types, tests, build, and a check that sync and storage stay in fuwa-core
npm run tauri dev    # the desktop app
```

The saved file is `state.json` in the app's private data folder (`fuwa_core::state`). In the browser dev server the same JSON is in localStorage under `fuwa-cards`.

Android APK builds need the Android SDK and a signing key that is not in git. There is no `signing/` folder in this repo.

## Releasing

Ship builds from **Actions → Release** (`workflow_dispatch` on [`release.yml`](.github/workflows/release.yml)). Start with **dry run** so the workflow uploads `fuwa-cards-<version>-setup.exe`, `fuwa-cards-<version>.apk`, `SHA256SUMS.txt`, and `SHA256SUMS.txt.minisig` without creating a GitHub release. The **`release`** environment holds the Android keystore and minisign secret; the in-app updater checks those checksums and signatures the same way as a PC `make-release.bat` run. See [AGENTS.md](AGENTS.md#release) for version bumps and changelog rules.

## NixOS / Linux (flake)

From a checkout with flakes enabled:

```bash
nix run .#fuwa-cards
nix build .#fuwa-cards
```

Add this repo as a flake input in your NixOS or Home Manager config and import `overlays.default` plus `nixosModules.default` or `homeManagerModules.default` to enable `programs.fuwa-cards`. The flake also pulls **[fuwa-core](https://github.com/Novuchuu/fuwa-core)**; for private GitHub access use `nix.settings.access-tokens` (`github.com=<token>`) or `git+ssh://git@github.com/Novuchuu/<repo>`. See [AGENTS.md](AGENTS.md) for flake output names and the NVIDIA/Wayland WebKit note.
