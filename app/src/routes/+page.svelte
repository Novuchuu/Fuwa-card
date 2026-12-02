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
  import { DEFAULT_DARK, DEFAULT_LIGHT } from '@fuwa/core/look/skins';
  import { today } from '$lib/schedule';

  if (typeof matchMedia !== 'undefined') {
    const applySkin = () => {
      document.documentElement.dataset.skin = matchMedia('(prefers-color-scheme: dark)').matches ? DEFAULT_DARK : DEFAULT_LIGHT;
    };
    applySkin();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySkin);
  }
  import Study from '$lib/Study.svelte';
  import Done from '$lib/Done.svelte';

  type View = 'home' | 'new-deck' | 'deck' | 'new-card' | 'study' | 'done';

  let view = $state<View>('home');
  let deckId = $state('');
  let deckName = $state('');
  let front = $state('');
  let back = $state('');
  let bothWays = $state(false);
  let status = $state('');
  let syncOpen = $state(false);
  let pairLink = $state('');
  let newsClosed = $state(localStorage.getItem(NEWS_KEY) === NEWS_VERSION);
  let tick = $state(Date.now());
  let studyStarted = $state(0);
  let studyFinished = $state(0);

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const cards = $derived(deck ? cardsIn(deck.id) : []);
  const due = $derived(today(C, tick));
  const session = $derived(view === 'study' || view === 'done');

  onMount(() => {
    const stops: (() => void)[] = [];
    const clock = setInterval(() => (tick = Date.now()), 1000);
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
      clearInterval(clock);
      clearInterval(t);
      document.removeEventListener('visibilitychange', away);
      stops.forEach((f) => f());
    };
  });

  function home() {
    view = 'home';
    status = '';
    tick = Date.now();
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
    bothWays = C.cards.length ? C.cards[C.cards.length - 1].both : false;
    status = '';
    view = 'new-card';
  }

  async function saveCard(e: SubmitEvent) {
    e.preventDefault();
    await addCard(deckId, front, back, bothWays);
    status = 'Card saved';
    view = 'deck';
  }

  function dueIn(id: string): number {
    return due.now.filter((f) => C.cards.find((c) => c.id === f.card)?.deck === id).length;
  }

  function startStudy() {
    if (due.now.length === 0) return;
    studyStarted = Date.now();
    view = 'study';
  }

  function finishStudy(finished: number) {
    studyFinished = finished;
    view = 'done';
  }

  const minutes = $derived(Math.max(1, Math.round(due.now.length / 5)));
  const countLine = $derived(
    due.now.length === 1 ? `1 card · about ${minutes} min` : `${due.now.length} cards · about ${minutes} min`
  );
</script>

<main class="app" class:session>
  {#if session}
    {#if view === 'study'}
      <Study now={tick} onstop={home} ondone={finishStudy} />
    {:else}
      <Done started={studyStarted} finished={studyFinished} ondone={home} />
    {/if}
  {:else}
    <header class="top">
      <h1>Fuwa Cards</h1>
      <span class="ver">{__APP_VERSION__}</span>
    </header>

    <div class="row">
      {#if view !== 'home'}
        <button type="button" class="btn quiet" onclick={home}>Decks</button>
      {:else}
        <button type="button" class="btn" class:quiet={C.cards.length > 0} onclick={openNewDeck}>New deck</button>
      {/if}
      <button type="button" class="btn quiet" onclick={() => (syncOpen = true)}>Sync</button>
    </div>

    {#if !ui.loaded}
      <p>Loading</p>
    {:else if ui.loadError}
      <p class="err" role="alert">{ui.loadError}</p>
    {:else if view === 'home'}
      {#if C.cards.length > 0}
        <section class="today" aria-label="Today">
          <div class="kicker">Today</div>
          <p class="num">{due.now.length}</p>
          {#if due.now.length === 0}
            <p class="soft">{due.later > 0 ? (due.later === 1 ? '1 card later today' : `${due.later} cards later today`) : "You're caught up"}</p>
          {:else}
            <p class="soft">{countLine}</p>
            <div class="chips">
              {#if due.review > 0}<span class="chip review">{due.review} review</span>{/if}
              {#if due.fresh > 0}<span class="chip fresh">{due.fresh} new</span>{/if}
            </div>
            <button type="button" class="btn study" onclick={startStudy}>Study</button>
          {/if}
        </section>
      {/if}
      {#if C.decks.length === 0}
        <p class="empty">No decks yet</p>
      {:else}
        <p class="kicker section">Decks</p>
        <ul class="decks">
          {#each C.decks as d (d.id)}
            <li class="deck">
              <button type="button" onclick={() => openDeck(d.id)}>{d.name}</button>
              {#if dueIn(d.id) > 0}
                <span class="pill">{dueIn(d.id)}</span>
              {:else}
                <span class="none">nothing due</span>
              {/if}
            </li>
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
        <label class="ways">
          <input type="checkbox" bind:checked={bothWays} />
          Both ways
        </label>
        <div class="row">
          <button type="submit" class="btn" disabled={!front.trim() || !back.trim()}>Save card</button>
          <button type="button" class="btn quiet" onclick={() => (view = 'deck')}>Cancel</button>
        </div>
      </form>
    {/if}
  {/if}
</main>

<Sheet open={syncOpen} onclose={() => (syncOpen = false)} label="Sync" tall>
  <SyncPage s={S} appName="Fuwa Cards" what="Decks, cards and reviews" />
</Sheet>
<PairAsk s={S} bind:link={pairLink} />
<SyncToast s={S} />
{#if ui.loaded && !newsClosed}
  <WhatsNew onclose={() => (newsClosed = true)} />
{/if}
