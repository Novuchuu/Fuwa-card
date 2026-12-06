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
  [lib, 'pub const SYNC_FORMAT: u64 = 6', 'format 6'],
  [lib, 'fuwa_core::state::read', 'state::read'],
  [lib, 'fuwa_core::state::write', 'state::write'],
  [lib, 'fuwa_core::backup::write', 'backup::write'],
  [conf, '"identifier": "app.fuwacards"', 'identifier'],
  [conf, '"devUrl": "http://localhost:1470"', 'dev URL'],
  [cargo, 'path = "../../../fuwa-core/rust"', 'cargo path'],
  [vite, 'port: 1470', 'vite port'],
  [vite, '"../../fuwa-core"', 'vite fs.allow'],
  [svelte, '"@fuwa/core": "../../fuwa-core/src"', 'alias'],
];
for (const [text, needle, label] of need) {
  if (!text.includes(needle)) problems.push(`missing ${label}: ${needle}`);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('guard: fuwa-core paths, ports 47325/47326, app.fuwacards, no local storage copies');
