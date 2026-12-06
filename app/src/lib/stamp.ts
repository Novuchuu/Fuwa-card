import { bury, emptyClock, isGone, observe, touch, type Clock, type FuwaMeta, type MergeSpec } from '@fuwa/core/merge';

/** `isGone` wants an index signature. Rows in this app are interfaces. */
export function buriedRow(row: { id: string; _fuwa?: FuwaMeta }): boolean {
  return isGone(row as { id: string; _fuwa?: FuwaMeta } & Record<string, unknown>);
}

/** Lists that sync. The clock that stamps them stays on this device. */
export const SYNC_LISTS = ['folders', 'templates', 'parts', 'decks', 'cards', 'reviews', 'media'] as const;

const spec: MergeSpec = { lists: SYNC_LISTS };
const CLOCK_KEY = 'fuwa-sync-clock:Fuwa Cards';
const DEVICE_KEY = 'fuwa-sync-device:Fuwa Cards';

let memory: Clock = emptyClock();

/** This device's id for version stamps. It is not part of the synced decks. */
export function deviceId(): string {
  try {
    const had = localStorage.getItem(DEVICE_KEY);
    if (had && !had.startsWith('_')) return had;
    const raw = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
    const id = raw.replace(/-/g, '').slice(0, 8);
    const safe = id && !id.startsWith('_') ? id : `d${id || 'evice'}`;
    localStorage.setItem(DEVICE_KEY, safe);
    return safe;
  } catch {
    return 'cards';
  }
}

function loadClock(): Clock {
  try {
    const raw = localStorage.getItem(CLOCK_KEY);
    const v = raw ? (JSON.parse(raw) as Clock).v : null;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      memory = { v: { ...v } };
      return { v: { ...memory.v } };
    }
  } catch {
    /* this run keeps the clock in memory */
  }
  return { v: { ...memory.v } };
}

function saveClock(c: Clock) {
  memory = { v: { ...c.v } };
  try {
    localStorage.setItem(CLOCK_KEY, JSON.stringify(memory));
  } catch {
    /* kept for this run */
  }
}

function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Stamp the fields this edit changed. `wall` is stored on `mod` for older readers. */
export function edit<T extends { id: string }>(record: T, patch: Record<string, unknown>, wall = Date.now()): T {
  const next = touch(plain(record), plain(patch), loadClock(), deviceId(), wall);
  saveClock(next.clock);
  return next.record;
}

/** Leave a tombstone so a later sync cannot bring the row back. */
export function gone<T extends { id: string }>(record: T, wall = Date.now()): T {
  const next = bury(plain(record), loadClock(), deviceId(), wall);
  saveClock(next.clock);
  return next.record;
}

/** Remember every stamp in a document the sync just applied. */
export function seenDoc(doc: unknown): void {
  saveClock(observe(loadClock(), doc, spec));
}
