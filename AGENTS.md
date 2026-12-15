# Agent guide — Fuwa Cards

Read this file before exploring the tree. It summarizes layout, commands, release flow, and guardrails for coding agents.

## What this repo is

Fuwa Cards is Novu's local-first, anime-styled flashcard app (Rust + SvelteKit + Tauri 2; Windows and Android). It is one app in the Fuwa family. Decks live in nested folders; study uses FSRS with **Again** / **Good**; device-to-device sync uses shared **fuwa-core** on TCP 47325 and discovery 47326. The app is fully local: the network is only used to sync between the owner's own devices. Never add telemetry, cloud services, sign-in accounts, ads, or payments. Product context: [README.md](README.md), screen decisions in [docs/decisions.md](docs/decisions.md).

## Architecture map

Sibling checkout layout (CI and local dev expect this):

```
../fuwa-core/          # private shared library (clone beside this repo)
../fuwa-dev/           # release/build scripts (Novu's machine; optional for CI)
Fuwa-card/             # this repo
```

| Path | Role |
|------|------|
| `nix/package.nix` | Linux/NixOS package (`cargo-tauri.hook`, embedded SvelteKit build) |
| `app/` | All shipped code: SvelteKit UI + Tauri shell |
| `app/src/routes/` | Single-page shell (`+page.svelte` routes views in-app) |
| `app/src/lib/` | Cards data model (`cards.ts`), FSRS (`schedule.ts`), screens (`Library`, `Study`, `Make`, …), `whatsNew.ts` |
| `app/src-tauri/src/lib.rs` | Tauri commands: `load_state` / `save_state` → `fuwa_core::state`, `SYNC_FORMAT`, sync wiring |
| `app/src-tauri/src/sync.rs` | Android background sync JNI; must clear JNI exceptions |
| `app/src-tauri/src/bin/fuwa-syncd.rs` | Windows sidecar bundled as `externalBin`; quiet sync then exit |
| `app/scripts/guard.mjs` | CI guard: fuwa-core paths, ports, no duplicate Rust storage modules |
| `app/scripts/link-core.mjs` | Symlinks `fuwa-core/node_modules` → `app/node_modules` for `svelte-check` |
| `tools/`, `*.bat` at repo root | Thin wrappers into `../fuwa-dev/tools/shared/` (`make-release`, `build-all`, `build-apk`, bump, updater) |
| `fuwa-app.json` | App metadata for fuwa-dev (slug, repo name, accent colour) |
| `docs/`, `mockups/` | Planning and UI mockups (not runtime) |
| `.cursor/environment.json` | Cloud Agent install: clones `fuwa-core`, `npm ci`, Linux Tauri deps |
| `.cursor/skills/verify-fuwa-cards/` | Browser Puppeteer smoke test on port 1470 |

**fuwa-core dependency** (path, not vendored):

- TypeScript alias `@fuwa/core` → `../../fuwa-core/src` (`app/svelte.config.js`, `vite.config.js`).
- Rust crate `fuwa-core` → `../../../fuwa-core/rust` (`app/src-tauri/Cargo.toml`, pin matches README, e.g. `0.11.2`).
- Shared UI (Sync page, skins, tokens), `state.json` I/O, backups, release checksum verification, sync engine.
- Do not copy `p2p.rs`, `state.rs`, `mine.rs`, or `backup.rs` into this repo; `npm run guard` fails if those files appear under `src-tauri/src/`.

**fuwa-dev dependency** (release only): `make-release.bat`, `build-all.bat`, `build-apk.bat`, and `tools/*.ps1` / `tools/bump-version.py` delegate to `../fuwa-dev`. Agents do not need fuwa-dev for `npm run verify`; release builds run on Novu's PC.

App id `app.fuwacards`, pairing scheme `fuwacards`, dev server `http://localhost:1470` (`strictPort`). Browser dev uses `localStorage` key `fuwa-cards`; Tauri uses `state.json` in the app data dir.

**Main frontend modules** (`app/src/lib/`):

- `store.svelte.ts` — loads/saves via Tauri or `localStorage`, sync hooks, navigation state.
- `cards.ts` / `tree.ts` — deck folder tree, cards, templates, media refs (synced JSON).
- `schedule.ts` — FSRS scheduling; `cram.ts` — practice without schedule changes.
- `browse.ts`, `hold.ts` — deck browsing, long-press menus, selection mode.
- `template.ts`, `media.ts` — template parts, pictures/sound on cards.
- `stamp.ts` — version stamps merged with fuwa-core sync lists (must match `LISTS` in `lib.rs`).
- Screens: `Library.svelte`, `DeckPage.svelte`, `Study.svelte`, `Make.svelte`, `Done.svelte`, `Stats.svelte`, `Settings.svelte`, `WhatsNew.svelte`.

Tests colocated as `*.test.ts` next to modules; run via `npm test`.

## Commands

Run from `app/` unless noted. Install fuwa-core beside this repo first (see `.cursor/environment.json`).

| Command | What it does |
|---------|----------------|
| `npm ci` (in `app/` and `../fuwa-core/`) | Install dependencies |
| `npm run dev` | Vite dev server on port 1470 |
| `npm run tauri dev` | Desktop shell + dev server |
| `npm run check` | `link-core.mjs`, `svelte-kit sync`, `svelte-check --fail-on-warnings` |
| `npm test` | Vitest (`vitest run`) |
| `npm run guard` | Architecture guard (needs `cargo` + sibling fuwa-core for JNI checks) |
| `npm run verify` | `check` + `test` + `build` + `guard` |
| `npm run build` | Production frontend static build |
| `npm run build:syncd` | Release `fuwa-syncd` binary staged under `src-tauri/binaries/` |
| `npm run desktop` | `build:syncd` + `tauri build` (desktop installer) |
| `build-all.bat` (repo root, Windows + fuwa-dev) | Desktop + Android release pipeline |
| `build-apk.bat` (repo root) | Android APK via fuwa-dev; requires SDK and a keystore **outside git** |

**CI** (`.github/workflows/ci.yml`, Ubuntu): the **`check`** job checks out `Novuchuu/fuwa-core` with secret `FUWA_CORE_TOKEN`, moves it to `../fuwa-core`, then runs **`npm run verify`**, **`npm run build:syncd`**, **`cargo check`** in `app/src-tauri`, and one Rust test that wrong minisign keys are rejected. The **`nix`** job runs **`nix flake check`** (Linux package via `cargo-tauri.hook`, embedded-frontend check, package layout smoke). CI does not build installers or APKs.

Optional smoke test after UI/save changes: `.cursor/skills/verify-fuwa-cards/` (`verify.mjs launch` / `drive`).

## Release

**GitHub Actions (preferred):** [`.github/workflows/release.yml`](.github/workflows/release.yml) is `workflow_dispatch` only. Use the **`release`** environment (secrets below). Default **`dry_run: true`** uploads the same four files as a workflow artifact; set **`dry_run: false`** to run `gh release create vX.Y.Z --target <sha>` with:

- `{slug}-{version}-setup.exe` (NSIS on `windows-latest`)
- `{slug}-{version}.apk` (signed on `ubuntu-latest`; certificate must match the latest existing release APK)
- `SHA256SUMS.txt` (lowercase SHA-256, two spaces, basename per line; setup exe then apk — same as `build-all.bat`)
- `SHA256SUMS.txt.minisig` (minisign of the sums file, checked against `app/src-tauri/release.pub`)

Release notes are the matching `## <version>` section of `CHANGELOG.md` plus the standard Downloads footer (same as `fuwa-dev/tools/shared/release-notes.ps1`). The job refuses mismatched versions in `app/package.json`, `app/src-tauri/Cargo.toml`, and `tauri.conf.json`. Publishing (`dry_run: false`) refuses if `v<version>` already exists; **dry run** may rebuild an already-shipped version to verify signing. Helper scripts live under [`.github/scripts/`](.github/scripts/).

| Actions secret | Role |
|----------------|------|
| `ANDROID_KEYSTORE_B64` | Base64 of `{slug}-release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | `fuwa` for Fuwa Cards |
| `MINISIGN_SECRET_KEY` | Passwordless `fuwa-release.key` contents (public key is `release.pub`) |

fuwa-core is checked out from public `main` (no `FUWA_CORE_TOKEN`). Updaters in fuwa-core fetch only those asset names from `https://github.com/Novuchuu/Fuwa-card/releases/download/v<version>/…` after minisign verification.

**Windows + fuwa-dev (still supported):**

1. Bump version with `tools/bump-version.py` (shared fuwa-dev script). Keep in sync: `app/package.json`, `app/src-tauri/Cargo.toml`, `app/src-tauri/tauri.conf.json` (and lockfiles after build).
2. Add user-facing notes: newest entry in `app/src/lib/whatsNew.ts` (`NEWS` array; `NEWS_VERSION` follows the first entry) and a section in `CHANGELOG.md`.
3. Commit and push to `main`.
4. Run **`make-release.bat`** at repo root, or dispatch the Release workflow on `main`. **`SHA256SUMS.txt`** is **minisign**-signed; only **`app/src-tauri/release.pub`** (public key) belongs in the repo.
5. Never commit or print private keys, keystores, keystore passwords, or `minisign` secret keys. Never create a new Android keystore in this repo. There is no `signing/` folder here.

If `SYNC_FORMAT` in `lib.rs` changes, bump it in `fuwa-syncd.rs` too; guard enforces a match. Older app versions may pause sync until both devices update (see comments in `lib.rs`).

## Conventions

**UI (from product rules):** New screens use colours and type from `@fuwa/core/look/tokens.css` (Night Bouquet mint `--accent`, periwinkle `--mark`, Shippori Mincho titles, Zen Maru Gothic body). Do not invent a second palette. CSS class names are unique per role. No unstyled text. Check layout at **412px** width and at desktop width before calling a screen done.

**Code:** Svelte 5 runes in newer code (`$state`, etc.). Card JSON shape lives in `app/src/lib/cards.ts` (currently format **7**: per-card layout parts and shared templates with a Both-ways default); Rust `SYNC_FORMAT` must match breaking changes. FSRS via `ts-fsrs`. Prefer `@fuwa/core` for sync UI, storage, and look — do not fork those modules here.

**Commits / PRs:** Short imperative subjects, sometimes `feat(scope):` or `docs:`; merge PRs with descriptive titles (see `git log`). Keep diffs focused.

**Guard script (`npm run guard`) protects:** fuwa-core path pins; sync ports and `app.fuwacards`; forbidden local copies of core storage/sync Rust; `default-run` / `fuwa-syncd` vs main app binary for Tauri bundling; no `mainBinaryName` in `tauri.conf.json`; `BackgroundSync` JNI methods in fuwa-core Kotlin must be `@JvmStatic` (guard reads `fuwa-core/android/.../BackgroundSync.kt`); `sync.rs` must describe and clear pending JNI exceptions.

**Gotchas:** Tauri bundles two Rust binaries — `default-run` must stay `fuwa-cards`. `build:syncd` must run before `tauri build` / `cargo check` on a clean tree (staged sidecar). Cloud CI cannot use `GITHUB_TOKEN` alone for private fuwa-core — needs `FUWA_CORE_TOKEN`. Android release signing is external. `fuwa_core::mcp` starts on desktop only (experimental local switch in Settings). R8/ProGuard: `app/src-tauri/gen/android/app/proguard-rules.pro` is mostly stock; Tauri may add `proguard-tauri.pro` at build time — do not strip fuwa-core JNI entry points.

## Nix / Linux

Root `flake.nix` builds a Tauri desktop package on `x86_64-linux` (NixOS and other Linux with flakes). It depends on the **[fuwa-core](https://github.com/Novuchuu/fuwa-core) flake** for the `../fuwa-core` layout, `fuwa-syncd`, and shared Tauri Linux native deps. Enable flakes (`nix-command` and `flakes` in `nix.conf`).

| Flake output | Attribute | Purpose |
|--------------|-----------|---------|
| Package | `packages.x86_64-linux.fuwa-cards` (`default`) | Wrapped Tauri app + `fuwa-syncd-x86_64-unknown-linux-gnu` sidecar, `.desktop` entry, icons |
| Checks | `checks.x86_64-linux.embedded-frontend`, `.smoke` | Embedded static frontend (no dev URL); headless xvfb launch |
| App | `apps.x86_64-linux.default` | `nix run` launcher |
| Dev shell | `devShells.x86_64-linux.default` | Rust, Node 22, fuwa-core Tauri Linux deps |
| Overlay | `overlays.default` | Adds `pkgs.fuwa-cards` |
| NixOS | `nixosModules.default` | `programs.fuwa-cards.enable` (+ optional `autostart`) |
| Home Manager | `homeManagerModules.default` | `programs.fuwa-cards.enable` (+ optional `autostart`) |

```bash
nix flake check
nix build .#fuwa-cards
nix run .#fuwa-cards
```

Until fuwa-core's Nix flake is on `main`, build with  
`--override-input fuwa-core github:Novuchuu/fuwa-core/cursor/nix-linux-flake-d6fc`  
(or the branch named in `flake.lock`).

**Private `fuwa-core` input:** set `access-tokens` in `nix.settings`, e.g. `github.com=<token>` via a secret file, or use `git+ssh://git@github.com/Novuchuu/fuwa-core`.

The wrapped binary sets `WEBKIT_DISABLE_DMABUF_RENDERER=1` (blank WebKit window on some NVIDIA + Wayland setups). Updates are via Nix, not an in-app Tauri updater.

When commands, paths, or CI steps change, update this file and `.cursor/rules/fuwa.mdc`.