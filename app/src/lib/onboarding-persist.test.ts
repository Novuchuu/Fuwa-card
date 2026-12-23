import { beforeEach, describe, expect, it, vi } from 'vitest';

const awayState = vi.hoisted(() => ({
  docs: [] as { id: string; data: string }[]
}));

vi.mock('@fuwa/core/native', async (importOriginal) => {
  const o = await importOriginal<typeof import('@fuwa/core/native')>();
  return {
    ...o,
    syncAway: vi.fn(async () => ({ on: true, path: 'away' })),
    syncAwayCollect: vi.fn(async () => awayState.docs)
  };
});

import { emptyCards } from './cards';
import { C, S, completeOnboarding, onboard, prepareFreshStart, saver } from './store.svelte';
import { addDeck } from './tree';

describe('onboarding persist', () => {
  beforeEach(async () => {
    awayState.docs = [];
    localStorage.removeItem('fuwa-cards');
    onboard.done = false;
    onboard.mayPersist = false;
    await prepareFreshStart();
  });

  it('writes onboarded true in the save that finishes first run', async () => {
    await completeOnboarding();
    const text = await saver.load();
    expect(text).toBeTruthy();
    const raw = JSON.parse(text!) as { onboarded?: boolean };
    expect(raw.onboarded).toBe(true);
    expect(onboard.done).toBe(true);
  });

  it('ignores sync apply queued while finishing fresh onboarding', async () => {
    const remote = addDeck(emptyCards(), '', 'Remote', 'd-remote', 1);
    awayState.docs = [{ id: 'peer', data: JSON.stringify(remote) }];
    void S.mergeAwayFromFolder('away');
    await completeOnboarding();
    expect(C.decks).toHaveLength(0);
    const text = await saver.load();
    expect(text).toBeTruthy();
    const raw = JSON.parse(text!) as { decks?: unknown[] };
    expect((raw.decks ?? []).length).toBe(0);
  });

  it('clears sync apply block when onboarding already finished', async () => {
    await completeOnboarding();
    const remote = addDeck(emptyCards(), '', 'Remote', 'd-remote', 1);
    await prepareFreshStart();
    awayState.docs = [{ id: 'peer', data: JSON.stringify(remote) }];
    const merged = await S.mergeAwayFromFolder('away');
    expect(merged).toBe(true);
    expect(C.decks.some((d) => d.name === 'Remote')).toBe(true);
  });
});