import { describe, it, expect } from 'vitest';
import {
  cardsAppPeers,
  inferOnboarded,
  mayPersistState,
  needsOnboarding,
  shouldBlockSeeding
} from './onboarding';
import type { SyncPeer } from '@fuwa/core/native';

const peer = (id: string, extra: Partial<SyncPeer> = {}): SyncPeer => ({
  id,
  name: id,
  last: 0,
  version: '0.7.0',
  format: 7,
  apk: false,
  ...extra
});

describe('onboarding', () => {
  it('needs onboarding until the flag is set', () => {
    expect(needsOnboarding(false)).toBe(true);
    expect(needsOnboarding(true)).toBe(false);
  });

  it('treats existing decks and cards as onboarded upgrades', () => {
    expect(inferOnboarded({})).toBe(false);
    expect(inferOnboarded({ onboarded: true })).toBe(true);
    expect(inferOnboarded({ decks: [{ id: 'd1', name: 'Animals', folder: '', template: 't1', mod: 1 }] })).toBe(true);
    expect(
      inferOnboarded({
        cards: [{ id: 'c1', deck: 'd1', template: 't1', values: {}, front: 'hi', back: '', both: true, mod: 1 }]
      })
    ).toBe(true);
    expect(
      inferOnboarded({
        decks: [{ id: 'd1', name: '', folder: '', template: '', mod: 1, _fuwa: { gone: true } }]
      })
    ).toBe(false);
  });

  it('does not persist before onboarding finishes', () => {
    expect(mayPersistState(false)).toBe(false);
    expect(mayPersistState(true)).toBe(true);
    expect(shouldBlockSeeding(false, true)).toBe(true);
    expect(shouldBlockSeeding(true, true)).toBe(false);
    expect(shouldBlockSeeding(false, false)).toBe(false);
  });

  it('only lists Fuwa Cards peers for first-run sync', () => {
    const me = { version: '0.7.0', format: 7, app_id: 'fuwa-cards' };
    const cards = peer('c1', { app_id: 'fuwa-cards', name: 'Phone' });
    const focus = peer('f1', { app_id: 'fuwa-focus', name: 'Focus PC' });
    expect(cardsAppPeers([cards, focus], me).map((p) => p.id)).toEqual(['c1']);
  });
});