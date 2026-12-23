<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { completeOnboarding, resetLibraryForFreshStart, S } from './store.svelte';
  import { canSync, takePairLink } from '@fuwa/core/native';
  import { cardsAppPeers } from './onboarding';
  import SyncPage from '@fuwa/core/ui/SyncPage.svelte';
  import PairAsk from '@fuwa/core/ui/PairAsk.svelte';
  import { readBackup, type Found } from './backup';
  import { restoreBackup } from './restore';

  let mode = $state<'welcome' | 'restore' | 'sync'>('welcome');
  let pairLink = $state('');
  let pulling = $state(false);
  let syncMsg = $state('');
  let showEmpty = $state(false);
  let poll: ReturnType<typeof setInterval> | null = null;
  /** Peers that were already paired when this screen opened (do not auto-sync them). */
  let skipAuto = new Set<string>();

  const sync = $derived(S.sync);
  const peers = $derived(cardsAppPeers(sync.peers, sync.me));
  const can = canSync();

  async function startFresh() {
    welcomeMsg = '';
    resetLibraryForFreshStart();
    try {
      await completeOnboarding();
    } catch {
      welcomeMsg = "Couldn't save on this device. Free up some space and try again.";
    }
  }

  let found = $state<(Found & { name: string }) | null>(null);
  let restoreMsg = $state('');
  let welcomeMsg = $state('');
  let restoreBusy = $state(false);
  let fileIn = $state<HTMLInputElement>();

  async function pickRestore(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    restoreMsg = '';
    const r = f.size > 50_000_000 ? null : readBackup(await f.text());
    found = r ? { ...r, name: f.name } : null;
    if (!r) restoreMsg = "That isn't a Fuwa Cards backup.";
  }

  async function finishRestore() {
    const f = found;
    if (!f) return;
    found = null;
    restoreBusy = true;
    try {
      await restoreBackup(f);
      await completeOnboarding();
    } catch (e) {
      restoreMsg = (e as Error).message || "That backup couldn't be restored.";
    } finally {
      restoreBusy = false;
    }
  }

  async function pull(id: string) {
    if (pulling) return;
    pulling = true;
    syncMsg = '';
    showEmpty = false;
    try {
      const r = await S.syncWith(id);
      if (r === 'done') {
        try {
          await completeOnboarding();
        } catch {
          syncMsg = "Synced, but this device couldn't save. Free up some space and try again.";
        }
      }
      else syncMsg = 'Could not sync yet. Try again.';
    } catch (e) {
      syncMsg = (e as Error).message;
    } finally {
      pulling = false;
    }
  }

  function notePeers() {
    for (const p of cardsAppPeers(sync.peers, sync.me)) {
      if (skipAuto.has(p.id)) continue;
      skipAuto.add(p.id);
      void pull(p.id);
    }
  }

  async function retryFind() {
    showEmpty = false;
    syncMsg = '';
    await S.refreshPeers();
    if (!cardsAppPeers(sync.peers, sync.me).length) showEmpty = true;
    else notePeers();
  }

  function openSync() {
    mode = 'sync';
    showEmpty = false;
    syncMsg = '';
    skipAuto = new Set(cardsAppPeers(sync.peers, sync.me).map((p) => p.id));
    if (can) void S.refreshPeers();
  }

  onMount(() => {
    const l = takePairLink('fuwacards');
    if (l) {
      mode = 'sync';
      pairLink = l;
    }
    if (can) {
      void S.refreshPeers().then(() => {
        skipAuto = new Set(cardsAppPeers(sync.peers, sync.me).map((p) => p.id));
      });
      poll = setInterval(() => {
        void S.refreshPeers().then(notePeers);
      }, 4000);
    }
  });
  onDestroy(() => poll && clearInterval(poll));
</script>

<PairAsk s={S} bind:link={pairLink} />

<div class="ob">
  <div class="petals" aria-hidden="true">
    {#each [[8, 12, 1.2], [82, 8, 1], [88, 30, 1.4], [5, 44, 0.9], [76, 58, 1.1], [12, 72, 1], [90, 82, 1.3]] as [x, y, s], i (i)}
      <svg style="left:{x}%;top:{y}%;width:{s * 20}px;height:{s * 20}px" viewBox="0 0 24 24">
        <g>
          {#each [0, 72, 144, 216, 288] as a (a)}<ellipse cx="12" cy="7" rx="3.2" ry="5" transform="rotate({a} 12 12)" />{/each}
        </g>
        <circle cx="12" cy="12" r="2" />
      </svg>
    {/each}
  </div>

  <div class="body">
    {#if mode === 'welcome'}
      <header class="hero">
        <span class="mark" aria-hidden="true">✿</span>
      <h1>Fuwa Cards</h1>
      <p class="sub">Soft flashcards on your devices</p>
      </header>
      {#if welcomeMsg}<p class="msg" role="alert">{welcomeMsg}</p>{/if}
      <p class="lead">Decks stay on your devices. Nothing is uploaded, and there is no account.</p>
      <div class="cta">
        <button type="button" class="btn big" onclick={startFresh}>Start fresh</button>
        <button type="button" class="btn big quiet" onclick={() => (mode = 'restore')}>Restore a backup</button>
        <button type="button" class="btn big quiet" onclick={openSync}>Sync from my other device</button>
      </div>
    {:else if mode === 'restore'}
      <button type="button" class="lnk back" onclick={() => (mode = 'welcome')}>‹ Back</button>
      <h1>Restore a backup</h1>
      <p class="sub">Choose a Fuwa Cards backup file. Folders, decks, cards and reviews come back onto this device.</p>
      {#if found}
        <div class="card">
          <p class="sub">
            {found.name}: {found.decks} {found.decks === 1 ? 'deck' : 'decks'}, {found.cards} {found.cards === 1 ? 'card' : 'cards'}
          </p>
          <div class="row obrow">
            <button type="button" class="btn quiet" onclick={() => (found = null)}>Cancel</button>
            <button type="button" class="btn" disabled={restoreBusy} onclick={finishRestore}>Restore</button>
          </div>
        </div>
      {:else}
        <button type="button" class="btn" disabled={restoreBusy} onclick={() => fileIn?.click()}>Choose a backup file…</button>
        <input bind:this={fileIn} class="sr" type="file" accept=".json,application/json" tabindex="-1" aria-hidden="true" onchange={pickRestore} />
      {/if}
      {#if restoreMsg}<p class="msg" role="status">{restoreMsg}</p>{/if}
    {:else}
      <button type="button" class="lnk back" onclick={() => (mode = 'welcome')}>‹ Back</button>
      <h1>Sync from my other device</h1>
      <p class="sub">Pair with a device that already has your decks, on the same Wi‑Fi. Fuwa Cards must be open there too.</p>
      {#if !can}
        <p class="sub">Wi‑Fi sync works in the installed app on your phone and PC, not in the browser preview.</p>
      {:else}
        {#if pulling}<p class="msg" role="status">Getting your decks…</p>{/if}
        {#if peers.length}
          <div class="card list">
            <p class="lab">Fuwa Cards on this Wi‑Fi</p>
            {#each peers as p (p.id)}
              <div class="peer">
                <span aria-hidden="true">{p.kind === 'pc' ? '🖥' : '📱'}</span>
                <span class="name">{p.name}</span>
                <button type="button" class="btn sm" disabled={pulling || !!sync.busy} onclick={() => pull(p.id)}>Sync</button>
              </div>
            {/each}
          </div>
        {:else if showEmpty}
          <div class="card empty">
            <p>No Fuwa Cards device found yet. Both devices need the same Wi‑Fi, with Fuwa Cards open on the other one.</p>
            <div class="row obrow">
              <button type="button" class="btn quiet" onclick={retryFind}>Retry</button>
              <button type="button" class="btn quiet" onclick={() => (mode = 'welcome')}>Back</button>
            </div>
          </div>
        {:else}
          <button type="button" class="btn quiet edge" onclick={retryFind}>Look for devices</button>
        {/if}
        {#if syncMsg}<p class="msg" role="status">{syncMsg}</p>{/if}
        <div class="syncWrap">
          <SyncPage s={S} appName="Fuwa Cards" what="Folders, decks, cards and reviews" />
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .ob {
    position: relative;
    max-width: 460px;
    margin: 0 auto;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    padding: calc(16px + env(safe-area-inset-top, 0px)) 20px 24px;
    box-sizing: border-box;
    color: var(--ink);
    font-family: var(--body);
  }
  .petals {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
  }
  .petals svg {
    position: absolute;
    opacity: 0.35;
  }
  .petals g {
    fill: color-mix(in srgb, var(--mark) 22%, transparent);
  }
  .petals circle {
    fill: color-mix(in srgb, var(--accent) 25%, transparent);
  }
  .body {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 14px;
    flex: 1;
  }
  .hero {
    text-align: center;
    margin-top: 12px;
  }
  .mark {
    font-size: 2.4rem;
    color: var(--accent);
  }
  h1 {
    margin: 8px 0 0;
    font-family: var(--display);
    font-weight: 500;
    font-size: 1.75rem;
    letter-spacing: 0.03em;
  }
  .sub {
    margin: 0;
    font-size: 14px;
    color: var(--soft);
    line-height: 1.5;
  }
  .lead {
    margin: 8px 0 0;
    font-size: 15px;
    line-height: 1.55;
    text-align: center;
  }
  .cta {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-top: 20px;
  }
  .btn.big {
    min-height: 52px;
    border-radius: 999px;
    font-size: 1rem;
    font-weight: 700;
    width: 100%;
  }
  .lnk.back {
    align-self: flex-start;
    min-height: 44px;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-size: 15px;
    padding: 0 4px;
  }
  .card.list {
    gap: 0;
    overflow: hidden;
    margin-bottom: 0;
  }
  .lab {
    margin: 0 0 6px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.12em;
    color: var(--soft);
  }
  .peer {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 52px;
    border-top: 1px solid var(--rule);
    padding: 4px 0;
  }
  .peer:first-of-type {
    border-top: 0;
  }
  .name {
    flex: 1;
    font-size: 15px;
    font-weight: 700;
  }
  .btn.sm {
    min-height: 36px;
    padding: 0 14px;
    font-size: 13px;
  }
  .obrow .btn {
    flex: 1;
  }
  .edge {
    border: 1px solid var(--rule);
  }
  .empty p {
    margin: 0;
    font-size: 14px;
    line-height: 1.55;
  }
  .msg {
    margin: 0;
    font-size: 14px;
  }
  .syncWrap {
    margin: 0 -8px;
  }
  .syncWrap :global(.fsync h3:first-child) {
    margin-top: 0;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }
</style>