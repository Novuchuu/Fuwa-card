<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import SyncPage from '@fuwa/core/ui/SyncPage.svelte';
  import PairAsk from '@fuwa/core/ui/PairAsk.svelte';
  import SyncToast from '@fuwa/core/ui/SyncToast.svelte';
  import { appDrawn, takePairLink } from '@fuwa/core/native';
  import { C, S, addCard, addDeck, cardsIn, load, saver, ui } from '$lib/store.svelte';
  import WhatsNew from '$lib/WhatsNew.svelte';
  import { NEWS_KEY, NEWS_VERSION } from '$lib/whatsNew';

  type View = 'home' | 'new-deck' | 'deck' | 'new-card';

  let view = $state<View>('home');
  let deckId = $state('');
  let deckName = $state('');
  let front = $state('');
  let back = $state('');
  let status = $state('');
  let syncOpen = $state(false);
  let pairLink = $state('');
  let newsClosed = $state(localStorage.getItem(NEWS_KEY) === NEWS_VERSION);

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const cards = $derived(deck ? cardsIn(deck.id) : []);

  onMount(() => {
    const stops: (() => void)[] = [];
    (async () => {
      await load();
      requestAnimationFrame(() => appDrawn());
      stops.push(await S.startSyncHost());
      stops.push(S.startAutoSync());
    })();
    const checkLink = () => {
      const l = takePairLink('fuwacards');
      if (l) pairLink = l;
    };
    checkLink();
    const t = setInterval(() => document.visibilityState === 'visible' && checkLink(), 1500);
    const away = () => {
      if (document.visibilityState === 'hidden') saver.saveNow();
    };
    document.addEventListener('visibilitychange', away);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', away);
      stops.forEach((f) => f());
    };
  });

  function home() {
    view = 'home';
    status = '';
  }

  function openNewDeck() {
    deckName = '';
    status = '';
    view = 'new-deck';
  }

  async function saveDeck(e: SubmitEvent) {
    e.preventDefault();
    const d = await addDeck(deckName);
    deckId = d.id;
    status = 'Deck saved';
    view = 'deck';
  }

  function openDeck(id: string) {
    deckId = id;
    status = '';
    view = 'deck';
  }

  function openNewCard() {
    front = '';
    back = '';
    status = '';
    view = 'new-card';
  }

  async function saveCard(e: SubmitEvent) {
    e.preventDefault();
    await addCard(deckId, front, back);
    status = 'Card saved';
    view = 'deck';
  }
</script>

<main class="app">
  <header class="top">
    <h1>Fuwa Cards</h1>
    <span class="ver">{__APP_VERSION__}</span>
  </header>

  <div class="row">
    {#if view !== 'home'}
      <button type="button" class="btn quiet" onclick={home}>Decks</button>
    {/if}
    <button type="button" class="btn quiet" onclick={() => (syncOpen = true)}>Sync</button>
  </div>

  {#if !ui.loaded}
    <p>Loading</p>
  {:else if ui.loadError}
    <p class="err" role="alert">{ui.loadError}</p>
  {:else if view === 'home'}
    <div class="row">
      <button type="button" class="btn" onclick={openNewDeck}>New deck</button>
    </div>
    {#if C.decks.length === 0}
      <p class="empty">No decks yet</p>
    {:else}
      <ul class="list">
        {#each C.decks as d (d.id)}
          <li><button type="button" onclick={() => openDeck(d.id)}>{d.name}</button></li>
        {/each}
      </ul>
    {/if}
  {:else if view === 'new-deck'}
    <form class="form" aria-label="New deck" onsubmit={saveDeck}>
      <label>
        Deck name
        <input name="deck" bind:value={deckName} autocomplete="off" />
      </label>
      <div class="row">
        <button type="submit" class="btn" disabled={!deckName.trim()}>Save deck</button>
        <button type="button" class="btn quiet" onclick={home}>Cancel</button>
      </div>
    </form>
  {:else if view === 'deck' && deck}
    <h2>{deck.name}</h2>
    <div class="row">
      <button type="button" class="btn" onclick={openNewCard}>New card</button>
    </div>
    <p class="status" role="status">{status}</p>
    {#if cards.length === 0}
      <p class="empty">No cards yet</p>
    {:else}
      <ul class="list">
        {#each cards as c (c.id)}
          <li class="card">
            <p class="front">{c.front}</p>
            <p class="back">{c.back}</p>
          </li>
        {/each}
      </ul>
    {/if}
  {:else if view === 'new-card' && deck}
    <h2>{deck.name}</h2>
    <form class="form" aria-label="New card" onsubmit={saveCard}>
      <label>
        Front
        <textarea bind:value={front}></textarea>
      </label>
      <label>
        Back
        <textarea bind:value={back}></textarea>
      </label>
      <div class="row">
        <button type="submit" class="btn" disabled={!front.trim() || !back.trim()}>Save card</button>
        <button type="button" class="btn quiet" onclick={() => (view = 'deck')}>Cancel</button>
      </div>
    </form>
  {/if}
</main>

<Sheet open={syncOpen} onclose={() => (syncOpen = false)} label="Sync" tall>
  <SyncPage s={S} appName="Fuwa Cards" what="Decks and text cards" />
</Sheet>
<PairAsk s={S} bind:link={pairLink} />
<SyncToast s={S} />
{#if ui.loaded && !newsClosed}
  <WhatsNew onclose={() => (newsClosed = true)} />
{/if}
