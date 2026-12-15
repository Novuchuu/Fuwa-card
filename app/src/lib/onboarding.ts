import { sameAppPeer, type SyncMe } from '@fuwa/core/versions';
import type { SyncPeer } from '@fuwa/core/native';

function goneRaw(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return true;
  const fuwa = (raw as Record<string, unknown>)._fuwa;
  return !!fuwa && typeof fuwa === 'object' && (fuwa as Record<string, unknown>).gone === true;
}

function cardHasContent(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const c = raw as Record<string, unknown>;
  if (goneRaw(c)) return false;
  const front = typeof c.front === 'string' ? c.front.trim() : '';
  const back = typeof c.back === 'string' ? c.back.trim() : '';
  if (front || back) return true;
  const values = c.values;
  if (values && typeof values === 'object' && !Array.isArray(values)) {
    for (const v of Object.values(values as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) return true;
    }
  }
  return false;
}

function rowLive(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  return typeof o.id === 'string' && !!o.id && !goneRaw(o);
}

/** True while the first-run sheet should cover the library. */
export function needsOnboarding(onboarded: boolean): boolean {
  return !onboarded;
}

/** Whether saved data implies onboarding is done (upgrades and restored decks). */
export function inferOnboarded(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  if (r.onboarded === true) return true;
  const decks = Array.isArray(r.decks) ? r.decks : [];
  for (const deck of decks) {
    if (rowLive(deck)) return true;
  }
  const cards = Array.isArray(r.cards) ? r.cards : [];
  for (const card of cards) {
    if (cardHasContent(card)) return true;
  }
  return false;
}

/** Do not write state until onboarding finishes (or loaded data was already onboarded). */
export function mayPersistState(onboarded: boolean): boolean {
  return onboarded;
}

/** While syncing on first run, do not create placeholder decks or mark What's new. */
export function shouldBlockSeeding(onboarded: boolean, awaitingFirstSync: boolean): boolean {
  return !onboarded && awaitingFirstSync;
}

/** Paired devices that run Fuwa Cards (not other Fuwa apps on the same pairing). */
export function cardsAppPeers(peers: SyncPeer[], me: SyncMe): SyncPeer[] {
  return peers.filter((p) => sameAppPeer(p, me));
}