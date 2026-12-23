import { describe, expect, it, vi } from 'vitest';
import { S, syncQuietly } from './store.svelte';

describe('syncQuietly', () => {
  it('collects from the away folder even when no peer is synced', async () => {
    const tick = vi.spyOn(S, 'awayFolderTick').mockResolvedValue();
    const refresh = vi.spyOn(S, 'refreshPeers').mockResolvedValue();
    Object.defineProperty(S.sync, 'peers', { value: [], configurable: true });
    await syncQuietly();
    expect(refresh).toHaveBeenCalled();
    expect(tick).toHaveBeenCalledTimes(1);
    tick.mockRestore();
    refresh.mockRestore();
  });
});