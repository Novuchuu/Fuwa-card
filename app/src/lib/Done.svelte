<script lang="ts">
  import { C } from './store.svelte';
  import { recap, type DeckRecap } from './schedule';

  let { started, finished, ondone, practice = false }: { started: number; finished: number; ondone: () => void; practice?: boolean } = $props();

  const summary = $derived(recap(C, started, finished));
  const max = $derived(Math.max(1, ...summary.decks.map((d) => d.learned + d.good + d.again)));
  const line = $derived.by(() => {
    const time = `${summary.minutes} min`;
    if (summary.later > 0) {
      const n = summary.later === 1 ? '1 card' : `${summary.later} cards`;
      return `${time} · ${n} later today`;
    }
    const n = summary.tomorrow === 1 ? '1 card' : `${summary.tomorrow} cards`;
    return `${time} · ${n} tomorrow`;
  });

  function parts(d: DeckRecap): { kind: string; n: number; word: string }[] {
    const out: { kind: string; n: number; word: string }[] = [];
    if (d.learned) out.push({ kind: 'learned', n: d.learned, word: 'learned' });
    if (d.good) out.push({ kind: 'good', n: d.good, word: 'good' });
    if (d.again) out.push({ kind: 'again', n: d.again, word: 'again' });
    return out;
  }
</script>

<div class="screen">
  {#if practice}
    <div class="ring"><span class="num">✓</span></div>
    <h1>Practice only</h1>
    <p class="soft">Nothing was saved to the schedule.</p>
    <button type="button" class="btn study" onclick={ondone}>Done</button>
  {:else}
  <div class="ring">
    <span class="num">{summary.cards}</span>
    <span class="soft">{summary.cards === 1 ? 'card done' : 'cards done'}</span>
  </div>
  <h2>Done for today</h2>
  <p class="next">{line}</p>
  {#if summary.decks.length}
    <div class="panel">
      {#each summary.decks as d, i (`${d.name}:${i}`)}
        {@const bits = parts(d)}
        {@const count = d.learned + d.good + d.again}
        <section class="deck" class:rule={i > 0}>
          <div class="row">
            <span class="name">{d.name}</span>
            <span class="soft">{count} {count === 1 ? 'card' : 'cards'}</span>
          </div>
          <div class="bar" style="width: {(100 * count) / max}%">
            {#each bits as bit, j (bit.kind)}
              <span class="seg {bit.kind}" class:first={j === 0} class:last={j === bits.length - 1} style="flex: {bit.n}"></span>
            {/each}
          </div>
          <div class="legend">
            {#each bits as bit (bit.kind)}
              <span class="item"><i class="dot {bit.kind}"></i><b>{bit.n}</b> <span class="soft">{bit.word}</span></span>
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {/if}
  <button type="button" class="floater" onclick={ondone}>Done</button>
  {/if}
</div>

<style>
  .screen {
    flex: 1; display: flex; flex-direction: column; align-items: center; gap: 16px;
    padding: 44px 18px 120px; text-align: center;
  }
  .ring {
    width: 150px; height: 150px; border-radius: 50%; border: 8px solid var(--accent); box-sizing: border-box;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
  }
  .num { font-family: var(--display); font-weight: 500; font-size: 51px; line-height: 1; color: var(--ink); }
  .soft { color: var(--soft); font-size: 13px; }
  h2 { font-family: var(--display); font-weight: 500; font-size: 24px; margin: 6px 0 0; }
  .next { margin: -8px 0 0; color: var(--soft); font-size: 13px; }
  .panel {
    width: 100%; background: var(--card-solid); border: 1px solid var(--rule); border-radius: 18px;
    overflow: hidden; text-align: left;
  }
  .deck { display: flex; flex-direction: column; gap: 7px; padding: 12px 14px; }
  .deck.rule { border-top: 1px solid var(--rule); }
  .row { display: flex; align-items: baseline; gap: 8px; }
  .name { flex: 1; font-weight: 700; }
  .bar { height: 14px; display: flex; gap: 2px; min-width: 28px; }
  .seg { min-width: 6px; }
  .seg.first { border-radius: 7px 0 0 7px; }
  .seg.last { border-radius: 0 7px 7px 0; }
  .seg.first.last { border-radius: 7px; }
  .learned { background: #6f93c9; }
  .good { background: var(--accent); }
  .again { background: #d9827d; }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 13px; }
  .item { display: flex; align-items: center; gap: 5px; }
  .item b { font-weight: 700; }
  .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .floater {
    position: fixed; z-index: 5; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom));
    transform: translateX(-50%); width: min(388px, calc(100vw - 32px)); min-height: 56px;
    border: 0; border-radius: 18px; background: var(--accent); color: var(--accent-ink);
    font: inherit; font-weight: 700; font-size: 17px;
    box-shadow: 0 12px 28px color-mix(in srgb, var(--accent) 35%, transparent);
  }
</style>
