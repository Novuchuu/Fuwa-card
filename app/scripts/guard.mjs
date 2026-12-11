import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const banned = [
  'src-tauri/src/p2p.rs',
  'src-tauri/src/state.rs',
  'src-tauri/src/mine.rs',
  'src-tauri/src/backup.rs',
];
const problems = [];
for (const rel of banned) {
  if (existsSync(join(root, rel))) problems.push(`local copy: ${rel}`);
}
const lib = readFileSync(join(root, 'src-tauri/src/lib.rs'), 'utf8');
const bin = readFileSync(join(root, 'src-tauri/src/bin/fuwa-syncd.rs'), 'utf8');
const conf = readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8');
const cargo = readFileSync(join(root, 'src-tauri/Cargo.toml'), 'utf8');
const vite = readFileSync(join(root, 'vite.config.js'), 'utf8');
const svelte = readFileSync(join(root, 'svelte.config.js'), 'utf8');
const need = [
  [lib, 'scheme: "fuwacards"', 'scheme'],
  [lib, 'slug: "fuwa-cards"', 'slug'],
  [lib, 'tcp_port: 47325', 'tcp port'],
  [lib, 'discovery_port: 47326', 'discovery port'],
  [lib, 'format: SYNC_FORMAT', 'format wired from SYNC_FORMAT'],
  [lib, 'pub const SYNC_FORMAT: u64 = 7', 'format 7'],
  [lib, 'fuwa_core::state::read', 'state::read'],
  [lib, 'fuwa_core::state::write', 'state::write'],
  [lib, 'fuwa_core::backup::write', 'backup::write'],
  [conf, '"identifier": "app.fuwacards"', 'identifier'],
  [conf, '"devUrl": "http://localhost:1470"', 'dev URL'],
  [cargo, 'path = "../../../fuwa-core/rust"', 'cargo path'],
  [vite, 'port: 1470', 'vite port'],
  [vite, '"../../fuwa-core"', 'vite fs.allow'],
  [svelte, '"@fuwa/core": "../../fuwa-core/src"', 'alias'],
  [lib, 'fuwa_core::release::set_pubkey', 'release public key at startup'],
  [lib, 'include_str!("../release.pub")', 'embedded release.pub'],
  [lib, 'run_background', 'background fallback'],
  [lib, 'sync::sync_history', 'sync history command'],
  [bin, 'scheme: "fuwacards"', 'syncd scheme'],
  [bin, 'slug: "fuwa-cards"', 'syncd slug'],
  [bin, 'tcp_port: 47325', 'syncd tcp port'],
  [bin, 'discovery_port: 47326', 'syncd discovery port'],
  [bin, 'app_data_dir("app.fuwacards")', 'syncd identifier'],
  [bin, 'fuwa_core::syncd::run', 'syncd run'],
  [cargo, 'version = "0.11.1"', 'fuwa-core 0.11.1'],
  [cargo, 'name = "fuwa-syncd"', 'syncd bin'],
  [conf, '"externalBin": ["binaries/fuwa-syncd"]', 'syncd sidecar'],
  [conf, 'npm run build:syncd', 'stage helper before the installer build'],
];
const format = lib.match(/pub const SYNC_FORMAT: u64 = (\d+)/);
if (!format) problems.push('missing SYNC_FORMAT');
else if (!bin.includes(`format: ${format[1]}`)) problems.push(`syncd format is not ${format[1]}`);
if (/"mainBinaryName"\s*:/.test(conf) || /"main-binary-name"\s*:/.test(conf)) {
  problems.push('mainBinaryName would rename the installed exe');
}
// Same rule as tauri-cli get_binaries: with two bins, the one named default-run is the app.
// npm run tauri build reads this from cargo metadata at the bundle step. CI runs this guard.
const meta = JSON.parse(
  execSync('cargo metadata --no-deps --format-version 1 --manifest-path src-tauri/Cargo.toml', {
    cwd: root,
    encoding: 'utf8',
  })
);
const appPkg = meta.packages.find((p) => p.name === 'fuwa-cards');
const binNames = appPkg.targets.filter((t) => t.kind.includes('bin')).map((t) => t.name);
const mains = binNames.filter((name) => name === appPkg.default_run);
if (appPkg.default_run !== appPkg.name || mains.length !== 1 || !binNames.includes('fuwa-syncd')) {
  problems.push(
    `main binary: default-run=${appPkg.default_run} bins=${binNames.join(',')}`
  );
}
for (const [text, needle, label] of need) {
  if (!text.includes(needle)) problems.push(`missing ${label}: ${needle}`);
}

// Rust calls these with GetStaticMethodID. A Kotlin object method is not static
// unless it is @JvmStatic, and a pending NoSuchMethodError kills the process.
const sync = readFileSync(join(root, 'src-tauri/src/sync.rs'), 'utf8');
const ktPath = join(root, '../../fuwa-core/android/src/main/java/app/fuwa/core/BackgroundSync.kt');
if (!existsSync(ktPath)) problems.push(`missing ${ktPath}`);
else {
  const kt = readFileSync(ktPath, 'utf8');
  const ktLines = kt.split('\n');
  const calls = [...sync.matchAll(/call_static_method\(\s*"app\/fuwa\/core\/BackgroundSync"\s*,\s*"(\w+)"/g)].map((m) => m[1]);
  if (calls.length === 0) problems.push('no BackgroundSync JNI calls found');
  for (const name of calls) {
    const at = ktLines.findIndex((line) => new RegExp(`^  fun ${name}\\(`).test(line));
    if (at < 0) {
      problems.push(`BackgroundSync.${name} is called from Rust but has no fun`);
      continue;
    }
    const above = ktLines.slice(Math.max(0, at - 8), at).join('\n');
    if (!above.includes('@JvmStatic')) problems.push(`BackgroundSync.${name} is not @JvmStatic`);
  }
}
if (!sync.includes('fn clear_pending_exception') || !sync.includes('exception_clear') || !sync.includes('exception_describe')) {
  problems.push('android JNI must describe and clear a pending exception');
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('guard: fuwa-core paths, ports 47325/47326, app.fuwacards, no local storage copies');
