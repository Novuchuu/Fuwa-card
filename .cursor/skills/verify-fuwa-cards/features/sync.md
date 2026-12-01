# Sync

Sync lets two copies of Fuwa Cards on the same Wi-Fi pair and exchange decks and cards. The page uses fuwa-core's Sync sheet. The sockets live in `fuwa_core::p2p`, started from `app/src-tauri/src/sync.rs`.

## Sub-features

- `sync-open` opens the Sync sheet from any screen.
- `sync-localhost` pairs two peers on 127.0.0.1 and exchanges a payload.
- `sync-ports` listens on TCP 47325 and discovers on UDP 47326, only after a device is paired or pairing starts.

## How to get to it (user POV)

- Choose **Sync** on the home screen or on a deck. The sheet is labelled `Sync`.
- In the Tauri app, the sheet can show a pairing code. A second device types the code or scans the link `fuwacards://pair?...`.

## Driving it with verify.mjs

Preconditions:

- For the sheet, the dev server is healthy at `http://127.0.0.1:1470/`.
- For a real pair, two Tauri processes with separate data directories, which this browser helper does not start.

- **Open the sheet.** Choose **Sync**. A dialog named `Sync` appears. In the dev server the sheet does not pair, because `canSync()` is false outside Tauri.
- **Localhost pair.** From the repo that has `fuwa-core` as a sibling, run `cargo test --lib --manifest-path ../fuwa-core/rust/Cargo.toml p2p::tests::pairs_syncs_and_swaps_files -- --exact` and `cargo test --lib --manifest-path ../fuwa-core/rust/Cargo.toml p2p::tests::two_phones_pair_and_either_can_start_a_sync -- --exact`. Each exits 0.
- **Proof.** The cargo lines say `ok`. The browser sheet is not that proof. Do not mark localhost sync passed from a screenshot of the Sync button.

## Gotchas

- The dev server never binds 47325 or 47326. A listening port during `npm run dev` means some other process.
- Fuwa Plan uses 47323/47324, Focus 47321/47322, Note 47331/47332. Cards must stay on 47325/47326.
- There is no second Fuwa Cards window in this helper. The localhost proof is the fuwa-core tests, which speak the same `p2p` API `sync.rs` calls.
- `npm run guard` fails if this repo grows its own `p2p.rs`.
