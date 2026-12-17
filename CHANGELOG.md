# Changelog

## Unreleased

## [0.7.6] - 2026-12-17

- Fixed the local network address used for six-digit discovery and QR pairing on Linux and Android. If discovery fails, enter the six digits and the local address shown alongside them.
- Android 17 asks for local network access when you start pairing or sync. Allow it on your trusted Wi-Fi network.
- Cards now opens pairing QR links from the Android camera.

## [0.7.5] - 2026-12-16

- **Away folder on Android with Google Drive.** The folder is written in a way Google Drive accepts, and if it still can't be written, the Sync status now shows the real reason instead of "unknown error". If it says the folder permission was lost, pick the folder again (fuwa-core#65).

## [0.7.4] - 2026-12-16

- **Fixed: on Android, a problem with the away folder could close the app shortly after opening when the away folder was on.** Now the app stays open, and the away folder just reports that it could not be used (fuwa-core#63).

## 0.7.3 (16 December 2026)

- **The away folder now actually syncs.** It writes after every save, after syncing on your Wi-Fi, every few minutes, and as soon as you pick the folder. Everything is encrypted before it leaves your device.
- **One Fuwa folder for every app.** Pick your Drive "Fuwa" folder once, and each app uses its own subfolder (focus, plan, note, cards).
- **Choose folder on PC.** There is a "Choose folder" button on the computer now.
- **Same key code on both devices.** Export the code on one device and import it on the other, with the same passphrase.

## 0.7.2 (15 December 2026)

- **Away folder, optional and off by default.** Pick a folder, for example one in Google Drive, and your devices can sync through it when they are not on the same Wi‑Fi. Everything is encrypted on your device before it is written to the folder, so the folder only ever holds encrypted files. To add a new device, export the key code on a device that already uses the folder and enter it on the new one (core 0.12.1, fuwa-core#58).

## 0.7.1 (15 December 2026)

- **Fuwa Hub.** Fuwa Hub on your PC can add cards, show what's due, and open a review (R key) through a local command inbox (fuwa-core 0.12.1). Nothing leaves your devices, and you can turn it off in Settings.
- **Android (sideload APK only, no Play Store).** Permissions reviewed for sideloading: notifications are asked for on Android 13+, and background sync declares network-state access.
- Background sync is on by default when you already have paired devices.
- Card pictures and sounds live in content-addressed **mine/** files (not base64 in the library JSON). Legacy inline media migrates on load; sync with an older peer still accepts inline bytes and stores them locally. Resumable media uses fuwa-core `p2p::finish` keys.
- First-run onboarding: **Start fresh**, **Restore a backup**, or **Sync from my other device** before the library opens. Sync pairs on your Wi‑Fi (the same flow as Settings) and only offers other **Fuwa Cards** devices. Nothing is written to disk until you finish, so an empty library is not duplicated on sync (#32).
- Import cards from plain text on a deck: paste AI output or open a `.txt` file, preview, skip duplicates, and export the same format (#34).
- Linux (Nix): the flake-built app embeds the SvelteKit frontend via Tauri’s custom protocol instead of loading the dev server URL (#36).

## 0.7.0 (11 December 2026)

- New card maker: a fixed portrait canvas to drag, resize, layer, align and snap parts, with typing boxes below it (#33).
- Templates save parts and their layout for both faces plus a Both-ways default, shared across all decks. Editing a template doesn't change existing cards.
- New part kinds: cloze and hint. Pictures from files or the camera, and audio recorded in the app.
- The Save/Cancel bar no longer covers the fields.
- Data format 7. Older formats still load, and cards without a layout keep the stacked look.

## 0.6.3 (9 December 2026)

- Background sync works in release builds on Android. R8 no longer strips the fuwa-core helper that Rust calls over JNI.
- Sync version notices only compare paired devices running Fuwa Cards. A Focus install on the same phone no longer looks like a newer Cards build.
- The paired-device list no longer shows duplicates for the same phone or computer.

## 0.6.2 (6 December 2026)

- Fixed the app closing right after it opens on Android.

## 0.6.1 (6 December 2026)

- Sync uses fuwa-core 0.11. Paired devices sync quietly, with no notification. A short history stays on this device, including what the background helper did.
- Background sync and away-from-home stay off until you turn them on. On Windows, turning background sync on adds a small helper that syncs once and then closes. It does not show a notification. A lost device can be removed. A hotspot or USB address can be typed.
- Edits and deletes keep a version stamp, so more than two devices can meet and still agree. A delete stays deleted.
- The save is format 6. A device still on 0.5.x pauses until it updates, because that build would drop the stamps. A save from an older format still opens. An existing pairing is kept.
- Settings has an experimental local MCP switch. It is off, and it listens only on this computer.
- An update from a paired phone, or a release you choose to download, is kept only when the signed checksum matches. The installer does not open until you ask.

## 0.5.1 (6 December 2026)

- Card answers are a normal line of text again. The back button no longer restyles them.
- On a deck, each card shows the front and one dim line for the back. Tags say Due now, Today, Tomorrow, or a short date. Empty filters stay hidden. Study sits under the list when something is due.
- Making a card uses a cleaner preview, labelled fields, and a Save bar that stays in reach.

## 0.5.0 (6 December 2026)

- Pictures and sounds stay on the device and sync with your other device. A sound can be a file or a hold-to-record clip.
- Type `[[word]]` to make a blank. Those cards are studied from the front only.
- Cram practises the cards you pick and does not change the schedule.
- Stats lists each deck. Settings is a short list: Sync, and study left as it is.
- An Android home-screen widget shows how many cards are waiting.
- The save is format 5. Both devices need this version before they sync again.

## 0.4.0 (4 December 2026)

- A deck has a template. Parts have names, and you can put text, a picture, a sound, or a line anywhere on the card.
- Making a card shows a live preview. The lock in the corner lets you add, remove, and move parts.
- An empty part shows nothing. Both ways stays as you last set it.
- Hold cards and choose Change template. Older saves become a Basic front-and-back template.
- The save is format 4. Both devices need this version before they sync again.
- The app icon is a periwinkle flower on a stack of cards.

## 0.3.1 (2 December 2026)

- Turning a card over shows the whole back on a phone.
- On Android, the status bar and the gesture bar no longer cover the screen.

## 0.3.0 (2 December 2026)

- Study from Today. Tap the card to turn it over, then answer Again or Good.
- Ten new cards a day. New cards wait while overdue reviews are still waiting.
- A two-way card shows one side a day.
- When you finish, you see how the sitting went.
- Folders nest as deep as you like. Home keeps Today on top and shows what is here as tiles.
- Make, rename, and delete folders and decks.
- On a deck, search the front and the back. Filter with New, Due, Learned, or Unlearned. With no filter, every card is listed newest first.
- Hold a tile or a card to select it. Move and copy between folders. On cards, More can start over, change direction, or export.
- Saves from the previous version open at Home. Reviews and folder changes sync with your other device on the same Wi-Fi.

## 0.2.0 (2 December 2026)

- Study from Today. Tap the card to turn it over, then answer Again or Good.
- Ten new cards a day. New cards wait while overdue reviews are still waiting.
- A two-way card shows one side a day.
- When you finish, you see how the sitting went.
- Reviews sync with your other device on the same Wi-Fi.

## 0.1.0 (1 December 2026)

First release.

- Make a deck and add a text card. It is still there after you close the app.
- Sync with another device on the same Wi-Fi, from Sync on the home screen. No account.
- Saving and syncing use the same shared Fuwa code as the other apps.
