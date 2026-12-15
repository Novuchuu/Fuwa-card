/*
 * Card pictures and sounds in mine/ (content-addressed files via fuwa-core). The synced JSON keeps
 * only ids and metadata; bytes live under img:… / snd:… keys beside the library file.
 */
import { invoke } from '@tauri-apps/api/core';
import { inApp } from '@fuwa/core/native';
import type { CardsData, MediaFile } from './cards';
import { dataUrl } from './media';

const urls: Record<string, string> = $state({});
const loading = new Set<string>();
const missing = new Map<string, number>();

export function mediaSrc(file: MediaFile | undefined): string {
  if (!file) return '';
  if (file.data) return dataUrl(file.mime, file.data);
  return urls[file.id] ?? '';
}

export function ensureMediaUrl(file: MediaFile): void {
  if (!file || file.data || !file.id || !inApp()) return;
  const failed = missing.get(file.id);
  if (loading.has(file.id) || (failed && Date.now() - failed < 30_000)) return;
  loading.add(file.id);
  void (async () => {
    try {
      const bytes = await invoke<ArrayBuffer>('mine_get', { key: file.id });
      const blob = new Blob([bytes], { type: file.mime || 'application/octet-stream' });
      urls[file.id] = URL.createObjectURL(blob);
      missing.delete(file.id);
    } catch {
      missing.set(file.id, Date.now());
    } finally {
      loading.delete(file.id);
    }
  })();
}

export async function putMediaFile(id: string, mime: string, blob: Blob): Promise<void> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (inApp()) {
    await invoke('mine_put', bytes, { headers: { 'x-key': id, 'x-kind': mime } });
  } else {
    memory.set(id, blob);
  }
  urls[id] = URL.createObjectURL(blob);
}

const memory = new Map<string, Blob>();

export async function putMediaBase64(id: string, mime: string, b64: string): Promise<void> {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  await putMediaFile(id, mime, new Blob([bin], { type: mime }));
}

/** After sync, try loading blobs that were missing before. */
export function retryMissingMedia(): void {
  missing.clear();
}

export function stripMediaBytes(data: CardsData): CardsData {
  const media = data.media.map((m) => (m.data ? { ...m, data: '' } : m));
  return { ...data, media };
}

/** Move inline base64 into mine/ and clear data fields. Returns whether anything changed. */
export async function migrateInlineMedia(data: CardsData): Promise<boolean> {
  let changed = false;
  for (const m of data.media) {
    if (!m.data || m.data.length === 0 || m.gone) continue;
    if (!m.id.startsWith('img:') && !m.id.startsWith('snd:')) continue;
    await putMediaBase64(m.id, m.mime, m.data);
    m.data = '';
    changed = true;
  }
  return changed;
}

/** Pull inline bytes from a peer into mine/ after a merge. */
export async function absorbInlineMedia(data: CardsData): Promise<boolean> {
  return migrateInlineMedia(data);
}