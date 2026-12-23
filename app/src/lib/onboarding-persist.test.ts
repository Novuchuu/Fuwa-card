import { beforeEach, describe, expect, it } from 'vitest';
import { completeOnboarding, onboard, prepareFreshStart, saver } from './store.svelte';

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
});