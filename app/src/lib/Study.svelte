<script lang="ts">
  import CardFace from './CardFace.svelte';
  import { cramNext } from './cram';
  import { answer, C } from './store.svelte';
  import { gradeWord, lineup, type FaceRef } from './schedule';
  import { untrack } from 'svelte';

  let {
    now,
    onstop,
    ondone,
    only = null,
    cram = null
  }: { now: number; onstop: () => void; ondone: (finished: number) => void; only?: string[] | null; cram?: string[] | null } = $props();

  function pool() {
    if (!only) return C;
    const allow = new Set(only);
    const cards = C.cards.filter((c) => allow.has(c.deck));
    const ids = new Set(cards.map((c) => c.id));
    return {
      format: C.format,
      folders: C.folders,
      templates: C.templates,
      parts: C.parts,
      media: C.media,
      decks: C.decks.filter((d) => allow.has(d.id)),
      cards,
      reviews: C.reviews.filter((r) => ids.has(r.card))
    };
  }

  let queue = $state<FaceRef[]>(untrack(() => (cram ? cram.map((id) => ({ card: id, side: 'f' as const })) : lineup(pool(), Date.now()))));
  let answered = $state(0);
  let show = $state(false);
  let busy = $state(false);
  let err = $state('');
  let seen = $state('');
  let closed = false;

  const face: FaceRef | undefined = $derived(queue[0]);
  const card = $derived(face ? C.cards.find((c) => c.id === face.card) : undefined);
  const deckName = $derived(card ? (C.decks.find((d) => d.id === card.deck)?.name ?? '') : '');
  const total = $derived(answered + queue.length);
  const pos = $derived(face ? answered + 1 : answered);
  const pct = $derived(total ? (pos / total) * 100 : 0);
  const againIn = $derived(face ? gradeWord(pool(), face, 'again', now) : '');
  const goodIn = $derived(face ? gradeWord(pool(), face, 'good', now) : '');
  const faceKey = $derived(face ? `${face.card}:${face.side}` : '');

  $effect(() => {
    if (closed) return;
    if (queue.length === 0 && !busy && !err) {
      closed = true;
      ondone(Date.now());
      return;
    }
    if (faceKey !== seen) {
      seen = faceKey;
      show = false;
    }
  });

  async function grade(rating: 'again' | 'good') {
    if (!face || busy) return;
    const current = face;
    busy = true;
    err = '';
    try {
      if (cram) {
        queue = cramNext(queue, rating);
        answered += 1;
        show = false;
        return;
      }
      await answer(current.card, current.side, rating);
      queue = lineup(pool(), Date.now(), current);
      answered += 1;
      show = false;
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    } finally {
      busy = false;
    }
  }

  function onkey(e: KeyboardEvent) {
    if (e.key === 'Escape') onstop();
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="screen">
  <header class="head">
    <button type="button" class="x" aria-label="Stop" onclick={onstop}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18"></path>
      </svg>
    </button>
    <div class="track" aria-hidden="true"><div class="fill" style="width: {pct}%"></div></div>
    <span class="pos">{pos}/{total}</span>
  </header>
  {#if card && face}
    <p class="where">{cram ? 'Cram' : deckName}</p>
    <div class="stage">
      <div class="flip" class:turned={show}>
        <button type="button" class="face prompt" aria-label="Show the answer" onclick={() => (show = true)}>
          <span class="sheet"><CardFace {card} side={face.side} parts={C.parts} media={C.media} study reveal={show} play={!show} /></span>
        </button>
        <button type="button" class="face answer" aria-label="Show the question" onclick={() => (show = false)}>
          <span class="sheet"><CardFace {card} side={face.side === 'f' ? 'b' : 'f'} parts={C.parts} media={C.media} study reveal play={show} /></span>
        </button>
      </div>
    </div>
    <div class="grades">
      {#if err}
        <p class="err" role="alert">{err}</p>
      {/if}
      {#if !show}
        <button type="button" class="reveal" onclick={() => (show = true)}>Show answer</button>
      {:else}
        <div class="two">
          <button type="button" class="again" disabled={busy} onclick={() => grade('again')}>
            Again<span class="sub">{againIn}</span>
          </button>
          <button type="button" class="good" disabled={busy} onclick={() => grade('good')}>
            Good<span class="sub">{goodIn}</span>
          </button>
        </div>
      {/if}
    </div>
  {:else if err}
    <p class="err" role="alert">{err}</p>
    <button type="button" class="reveal home" onclick={onstop}>Home</button>
  {/if}
</div>

<style>
  .screen { flex: 1; display: flex; flex-direction: column; min-height: 100%; }
  .head { display: flex; align-items: center; gap: 10px; padding: 12px 14px 8px; }
  .x {
    width: 44px; height: 44px; border: 0; background: transparent; color: var(--soft);
    border-radius: 12px; display: flex; align-items: center; justify-content: center; padding: 0;
  }
  .track { flex: 1; height: 6px; border-radius: 3px; background: var(--g0); overflow: hidden; }
  .fill { height: 100%; background: var(--g2); }
  .pos { color: var(--soft); font-size: 13px; font-variant-numeric: tabular-nums; min-width: 44px; text-align: right; }
  .where { text-align: center; color: var(--soft); font-size: 13px; margin: 0; }
  .stage { flex: 1; display: flex; perspective: 1400px; padding: 16px 18px 0; min-height: 280px; }
  .flip {
    position: relative; flex: 1; transform-style: preserve-3d;
    transition: transform 0.45s cubic-bezier(0.3, 0.7, 0.3, 1);
  }
  .flip.turned { transform: rotateY(180deg); }
  .face {
    position: absolute; inset: 0; margin: 0; padding: 0; border: 0; background: transparent;
    color: inherit; font: inherit; cursor: pointer;
    backface-visibility: hidden; -webkit-backface-visibility: hidden;
    transform-style: preserve-3d;
  }
  .prompt { transform: rotateY(0deg); }
  .answer { transform: rotateY(180deg); }
  .flip:not(.turned) .answer { pointer-events: none; }
  .flip.turned .prompt { pointer-events: none; }
  .sheet {
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    padding: 28px; overflow: auto; background: var(--card-solid); border: 1px solid var(--rule); border-radius: 24px;
  }
  .grades { padding: 18px 18px calc(26px + env(safe-area-inset-bottom)); }
  .reveal, .again, .good { font: inherit; font-weight: 700; font-size: 17px; border-radius: 18px; min-height: 64px; }
  .reveal { width: 100%; border: 0; background: var(--accent); color: var(--accent-ink); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .again, .good {
    display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.25;
  }
  .again { border: 1px solid var(--rule); background: var(--card-solid); color: var(--ink); }
  .good { border: 0; background: var(--accent); color: var(--accent-ink); }
  .sub { font-size: 12px; font-weight: 400; }
  .again .sub { color: var(--soft); }
  .good .sub { opacity: 0.85; }
  .again:disabled, .good:disabled { opacity: 0.45; }
  .reveal.home { margin: 24px 18px; width: auto; }
  .err { color: var(--danger); margin: 0 0 8px; text-align: center; }
</style>
