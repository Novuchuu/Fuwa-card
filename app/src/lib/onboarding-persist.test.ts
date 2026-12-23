import { beforeEach, describe, expect, it } from 'vitest';
import { emptyCards } from './cards';
import {
  C,
  completeOnboarding,
  enqueueSyncApply,
  onboard,
  prepareFreshStart,
  saver
} from './store.svelte';
import { addDeck } from './tree';

describe('onboarding persist', () => {
  beforeEach(async () => {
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
    enqueueSyncApply(remote);
    await completeOnboarding();
    expect(C.decks).toHaveLength(0);
    const text = await saver.load();
    expect(text).toBeTruthy();
    const raw = JSON.parse(text!) as { decks?: unknown[] };
    expect((raw.decks ?? []).length).toBe(0);
  });
});