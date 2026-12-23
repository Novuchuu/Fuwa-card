import { beforeEach, describe, expect, it } from 'vitest';
import { emptyCards } from './cards';
import { needsOnboarding } from './onboarding';
import { C, completeOnboarding, onboard, prepareFreshStart, saver, ui } from './store.svelte';

async function startFreshLikeWelcome(): Promise<void> {
  await prepareFreshStart();
  await completeOnboarding();
}

describe('onboarding start fresh', () => {
  beforeEach(() => {
    localStorage.removeItem('fuwa-cards');
    onboard.done = false;
    onboard.mayPersist = false;
    ui.loaded = true;
    ui.loadError = '';
  });

  it('completes first run the same way as Start fresh', async () => {
    expect(needsOnboarding(onboard.done)).toBe(true);
    await startFreshLikeWelcome();
    expect(onboard.done).toBe(true);
    expect(needsOnboarding(onboard.done)).toBe(false);
    expect(C.decks).toHaveLength(0);
    expect(C.cards).toHaveLength(0);
    const text = await saver.load();
    expect(text).toBeTruthy();
    const raw = JSON.parse(text!) as { onboarded?: boolean };
    expect(raw.onboarded).toBe(true);
  });

  it('does not nest finish work when start fresh is tapped twice quickly', async () => {
    await prepareFreshStart();
    await Promise.all([completeOnboarding(), completeOnboarding()]);
    expect(onboard.done).toBe(true);
    const text = await saver.load();
    expect(JSON.parse(text!).onboarded).toBe(true);
  });

  it('clears seeded library from prepareFreshStart before saving', async () => {
    await prepareFreshStart();
    expect(C).toMatchObject(emptyCards());
    await completeOnboarding();
    expect(C.decks).toHaveLength(0);
  });
});