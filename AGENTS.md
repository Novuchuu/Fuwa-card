# Fuwa Cards

Keep user data local. Do not add telemetry, accounts or cloud backends. Keep sync between paired devices. Use sibling `../fuwa-core` for storage, sync and shared UI.

## Development

- Run `npm ci` in `../fuwa-core/` and then in `app/`. Private core checkouts in CI need `FUWA_CORE_TOKEN`.
- From `app/`, run `npm run dev` on port 1470 or `npm run tauri dev` for desktop. Run `npm run verify` before a PR.
- Run `npm run build:syncd` in `app/` before native checks or bundling. Run `cargo +stable check` in `app/src-tauri/`. Keep `default-run = "fuwa-cards"` so Tauri launches the app.
- For Linux packaging, check the pinned core revision in `flake.lock` and run `nix flake check` from the repo root.

## Implementation

- Use shared theme tokens, component-specific classes and styled text. Check new screens at 412px and desktop widths.
- Preserve Android JNI entry points through R8 minification.
- Keep study scheduling in `schedule.ts` (FSRS). See [screen decisions](docs/decisions.md) for UI context. Keep Cards free of ads and payments.
- Keep `cards.ts` compatible with saved decks. Match the lists in `stamp.ts` to Rust `LISTS` and update `SYNC_FORMAT` for breaking changes.
- Keep `npm run guard` passing. Preserve `app.fuwacards`, ports 47325/47326 and the core path dependencies. Leave `mainBinaryName` unset.
- In `sync.rs`, describe and clear pending JNI exceptions. Keep Kotlin BackgroundSync entry points `@JvmStatic`. Keep MCP desktop-only, local and opt-in.
- Run the wrong-key rejection test in `.github/workflows/ci.yml` when changing installer verification.

## Releases

From the repo root, `python3 tools/bump-version.py X.Y.Z` delegates to sibling `../fuwa-dev`. Update the matching `CHANGELOG.md` section. Update the newest `NEWS` entry in `app/src/lib/whatsNew.ts`. The manual [release workflow](.github/workflows/release.yml) checks the APK certificate against the previous release. Preserve the installer and APK filenames expected by the updater.

For local releases, `make-release.bat` runs on the signing PC from clean, published main branches. Verify the minisign signature on `SHA256SUMS.txt` and reject test-signed APKs. Never log or commit signing secrets, private keys, keystores or passwords. Never generate release keys or keystores.
