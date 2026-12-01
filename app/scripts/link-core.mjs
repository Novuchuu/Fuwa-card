/**
 * svelte-check resolves imports from the file that contains them. fuwa-core's
 * page code lives outside this app, so it needs to see this app's packages.
 * Point fuwa-core/node_modules at this app when that folder is missing.
 * A real install in fuwa-core is left alone.
 */
import { lstatSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dest = resolve(app, '../../fuwa-core/node_modules');
const src = join(app, 'node_modules');

let kind = 'missing';
try {
  const st = lstatSync(dest);
  kind = st.isSymbolicLink() ? 'link' : 'dir';
} catch {
  kind = 'missing';
}
if (kind === 'dir') {
  console.log('link-core: fuwa-core already has node_modules');
} else if (kind === 'link' && readlinkSync(dest) === src) {
  console.log('link-core: already linked');
} else {
  if (kind === 'link') unlinkSync(dest);
  symlinkSync(src, dest);
  console.log('link-core: linked fuwa-core/node_modules to this app');
}
