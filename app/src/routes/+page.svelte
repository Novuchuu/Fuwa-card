<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import SyncPage from '@fuwa/core/ui/SyncPage.svelte';
  import PairAsk from '@fuwa/core/ui/PairAsk.svelte';
  import SyncToast from '@fuwa/core/ui/SyncToast.svelte';
  import { appDrawn, takePairLink } from '@fuwa/core/native';
  import { C, S, addCard, load, saver, ui } from '$lib/store.svelte';
  import WhatsNew from '$lib/WhatsNew.svelte';
  import { NEWS_KEY, NEWS_VERSION } from '$lib/whatsNew';
  import { DEFAULT_DARK, DEFAULT_LIGHT } from '@fuwa/core/look/skins';
  import Library from '$lib/Library.svelte';
  import DeckPage from '$lib/DeckPage.svelte';
  import Study from '$lib/Study.svelte';
  import Done from '$lib/Done.svelte';

  if (typeof matchMedia !== 'undefined') {
    const applySkin = () => {
      document.documentElement.dataset.skin = matchMedia('(prefers-color-scheme: dark)').matches ? DEFAULT_DARK : DEFAULT_LIGHT;
    };
    applySkin();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySkin);
  }

  type View = 'home' | 'deck' | 'new-card' | 'study' | 'done';

  let view = $state<View>('home');
  let deckId = $state('');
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
  let studyOnly = $state<string[] | null>(null);
  let folderId = $state('');

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const session = $derived(view === 'study' || view === 'done');

  $effect(() => {
    if (!ui.loaded || session) return;
    if ((view === 'deck' || view === 'new-card') && !deck) view = 'home';
  });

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
    folderId = '';
    view = 'home';
    status = '';
    tick = Date.now();
  }

  function backFromDeck() {
    status = '';
    view = 'home';
  }

  function openDeck(id: string, notice = '') {
    deckId = id;
    status = notice;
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

  function startStudy(only: string[] | null) {
    studyOnly = only;
    studyStarted = Date.now();
    view = 'study';
  }

  function finishStudy(finished: number) {
    studyFinished = finished;
    view = 'done';
  }
</script>

<main class="app" class:session>
  {#if session}
    {#if view === 'study'}
      <Study now={tick} only={studyOnly} onstop={home} ondone={finishStudy} />
    {:else}
      <Done started={studyStarted} finished={studyFinished} ondone={home} />
    {/if}
  {:else if !ui.loaded}
    <p>Loading</p>
  {:else if ui.loadError}
    <p class="err" role="alert">{ui.loadError}</p>
  {:else if view === 'home'}
    <Library bind:folderId now={tick} onsync={() => (syncOpen = true)} onstudy={startStudy} onopen={openDeck} />
  {:else if view === 'deck' && deck}
    <DeckPage {deckId} now={tick} notice={status} onsync={() => (syncOpen = true)} onback={backFromDeck} onnew={openNewCard} />
  {:else if view === 'new-card' && deck}
    <div class="bar">
      <button type="button" class="back" onclick={() => (view = 'deck')}>‹</button>
      <h2 class="grow">{deck.name}</h2>
      <button type="button" class="btn quiet" onclick={() => (syncOpen = true)}>Sync</button>
    </div>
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
</main>

<Sheet open={syncOpen} onclose={() => (syncOpen = false)} label="Sync" tall>
  <SyncPage s={S} appName="Fuwa Cards" what="Folders, decks, cards and reviews" />
</Sheet>
<PairAsk s={S} bind:link={pairLink} />
<SyncToast s={S} />
{#if ui.loaded && !newsClosed}
  <WhatsNew onclose={() => (newsClosed = true)} />
{/if}
