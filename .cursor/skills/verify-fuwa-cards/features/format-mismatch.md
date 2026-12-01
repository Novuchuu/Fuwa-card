# Format mismatch

A copy of Fuwa Cards refuses data whose format is not 1. On the wire, `fuwa_core::p2p` sends no deck JSON when the other device's format differs. In the page, `parseCards` throws and the saved file is not applied.

## Sub-features

- `format-file` rejects a JSON document with `"format": 2`.
- `format-wire` rejects a peer that says its format is not this app's format, and applies nothing new.

## How to get to it (user POV)

- There is no button for this. A person sees it when a reload cannot read the file, or when Sync skips a device that is on another format.
- The load error starts with `This copy of Fuwa Cards uses format 1`.

## Driving it with verify.mjs

Preconditions:

- `app/node_modules` is installed.
- `fuwa-core` is the sibling the Cargo path points at.

- **File.** Run `npm test -- --run src/lib/cards.test.ts` from `app/`. The test named `refuses a different format` passes, and a format 1 deck still loads in `reads a deck and a text card back`.
- **Wire.** Run `cargo test --lib --manifest-path ../fuwa-core/rust/Cargo.toml p2p::tests::versions_are_noted_and_a_different_format_is_refused -- --exact`. The test passes. Its middle checks that a hello with a higher format gets a `version` reply and an empty body.
- **Proof.** Both commands exit 0. A browser reload of a normal deck is not this proof.

## Gotchas

- The wire test also checks clock skew. If it fails on `left: 119` and `right: 120` at `their_skew`, that assertion moved by one millisecond. Rerun the test. Do not change Cards to satisfy it.
- Format 1 is `SYNC_FORMAT` in `app/src-tauri/src/lib.rs` and `FORMAT` in `app/src/lib/cards.ts`. They are the same number. Bump both together when the saved shape changes.
- `npm run dev` will not show the wire refusal. The dev server does not sync.
