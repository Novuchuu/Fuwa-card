<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import SyncPage from '@fuwa/core/ui/SyncPage.svelte';
  import PairAsk from '@fuwa/core/ui/PairAsk.svelte';
  import SyncToast from '@fuwa/core/ui/SyncToast.svelte';
  import { appDrawn, onDesktopApp, takePairLink } from '@fuwa/core/native';
  import { C, S, load, onboard, saver, startDesktopAwaySync, syncQuietly, ui } from '$lib/store.svelte';
  import Onboarding from '$lib/Onboarding.svelte';
  import { needsOnboarding } from '$lib/onboarding';
  import Make from '$lib/Make.svelte';
  import WhatsNew from '$lib/WhatsNew.svelte';
  import { NEWS_KEY, NEWS_VERSION } from '$lib/whatsNew';
  import { DEFAULT_DARK, DEFAULT_LIGHT } from '@fuwa/core/look/skins';
  import Library from '$lib/Library.svelte';
  import DeckPage from '$lib/DeckPage.svelte';
  import Study from '$lib/Study.svelte';
  import Done from '$lib/Done.svelte';
  import Stats from '$lib/Stats.svelte';
  import Settings from '$lib/Settings.svelte';
  import { today } from '$lib/schedule';
  import { publishWidget } from '$lib/widget';
  import { startCardsHub } from '$lib/hubRun';

  if (typeof matchMedia !== 'undefined') {
    const applySkin = () => {
      document.documentElement.dataset.skin = matchMedia('(prefers-color-scheme: dark)').matches ? DEFAULT_DARK : DEFAULT_LIGHT;
    };
    applySkin();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySkin);
  }

  type View = 'home' | 'deck' | 'new-card' | 'study' | 'done' | 'stats' | 'settings';

  let view = $state<View>('home');
  let deckId = $state('');
  let status = $state('');
  let syncOpen = $state(false);
  let pairLink = $state('');
  let newsClosed = $state(localStorage.getItem(NEWS_KEY) === NEWS_VERSION);
  let tick = $state(Date.now());
  let studyStarted = $state(0);
  let studyFinished = $state(0);
  let studyOnly = $state<string[] | null>(null);
  let cramIds = $state<string[] | null>(null);
  let folderId = $state('');

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const session = $derived(view === 'study' || view === 'done');

  $effect(() => {
    if (!ui.loaded || session) return;
    if ((view === 'deck' || view === 'new-card') && !deck) view = 'home';
  });

  let cardServices = $state(false);
  $effect(() => {
    if (!ui.loaded || !onboard.done || cardServices) return;
    cardServices = true;
    let stops: (() => void)[] = [];
    void (async () => {
      stops.push(await S.startSyncHost());
      stops.push(S.startAutoSync());
      if (onDesktopApp()) stops.push(startDesktopAwaySync());
      const { invoke } = await import('@tauri-apps/api/core');
      const due = await invoke<boolean>('sync_android_due').catch(() => false);
      if (due) {
        try {
          await syncQuietly();
          await invoke('sync_android_clear_due');
        } catch {
          /* next resume */
        }
      }
    })();
    return () => {
      cardServices = false;
      stops.forEach((f) => f());
      stops = [];
    };
  });

  onMount(() => {
    const stops: (() => void)[] = [];
    const clock = setInterval(() => (tick = Date.now()), 1000);
    const onResume = async () => {
      if (!onboard.done) return;
      const { invoke } = await import('@tauri-apps/api/core');
      const due = await invoke<boolean>('sync_android_due').catch(() => false);
      if (!due) return;
      try {
        await syncQuietly();
        await invoke('sync_android_clear_due');
      } catch {
        /* leave the tick set so the next resume tries again */
      }
    };
    (window as unknown as { __fuwaDue?: () => void }).__fuwaDue = () => {
      void onResume();
    };
    void load().then(async () => {
      requestAnimationFrame(() => appDrawn());
      stops.push(startCardsHub());
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        if (await invoke<boolean>('take_fuwa_study_launch')) startStudy(null);
      } catch {
        /* browser dev */
      }
    });
    const checkLink = () => {
      const l = takePairLink('fuwacards');
      if (l) pairLink = l;
    };
    checkLink();
    const t = setInterval(() => document.visibilityState === 'visible' && checkLink(), 1500);
    const away = () => {
      if (document.visibilityState === 'hidden') saver.saveNow();
      else void onResume();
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
    cramIds = null;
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
    status = '';
    view = 'new-card';
  }

  function savedCard() {
    status = 'Card saved';
    view = 'deck';
  }

  function startStudy(only: string[] | null) {
    cramIds = null;
    studyOnly = only;
    studyStarted = Date.now();
    view = 'study';
  }

  function startCram(ids: string[]) {
    if (!ids.length) return;
    cramIds = ids;
    studyOnly = null;
    studyStarted = Date.now();
    view = 'study';
  }

  function finishStudy(finished: number) {
    studyFinished = finished;
    view = 'done';
  }

  $effect(() => {
    if (!ui.loaded || !onboard.done) return;
    const day = today(C, Date.now());
    publishWidget(`${day.now.length}\n${day.review} review · ${day.fresh} new`);
  });
</script>

<main class="app" class:session>
  {#if session}
    {#if view === 'study'}
      <Study now={tick} only={studyOnly} cram={cramIds} onstop={home} ondone={finishStudy} />
    {:else}
      <Done started={studyStarted} finished={studyFinished} practice={cramIds !== null} ondone={home} />
    {/if}
  {:else if !ui.loaded}
    <p>Loading</p>
  {:else if ui.loadError}
    <p class="err" role="alert">{ui.loadError}</p>
  {:else if needsOnboarding(onboard.done)}
    <Onboarding />
  {:else if view === 'home'}
    <Library bind:folderId now={tick} onsync={() => (syncOpen = true)} onstudy={startStudy} onopen={openDeck} oncram={startCram} onstats={() => (view = 'stats')} onsettings={() => (view = 'settings')} />
  {:else if view === 'stats'}
    <Stats now={tick} onback={home} />
  {:else if view === 'settings'}
    <Settings onback={home} onsync={() => (syncOpen = true)} />
  {:else if view === 'deck' && deck}
    <DeckPage
      {deckId}
      now={tick}
      notice={status}
      onsync={() => (syncOpen = true)}
      onback={backFromDeck}
      onnew={openNewCard}
      oncram={startCram}
      onstudy={() => startStudy([deckId])}
      onnotice={(t) => (status = t)}
    />
  {:else if view === 'new-card' && deck}
    <Make {deckId} ondone={savedCard} oncancel={() => (view = 'deck')} />
  {/if}
</main>

<Sheet open={syncOpen} onclose={() => (syncOpen = false)} label="Sync" tall>
  <SyncPage s={S} appName="Fuwa Cards" what="Folders, decks, cards and reviews" />
</Sheet>
<PairAsk s={S} bind:link={pairLink} />
<SyncToast s={S} />
{#if ui.loaded && onboard.done && !newsClosed}
  <WhatsNew onclose={() => (newsClosed = true)} />
{/if}
