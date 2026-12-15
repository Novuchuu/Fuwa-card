import type { Found } from './backup';
import { applyRestore } from './store.svelte';

/** Replace this device's library with a backup, then allow saving. */
export async function restoreBackup(found: Found): Promise<void> {
  await applyRestore(found.data);
}