<script lang="ts">
  import { C } from './store.svelte';
  import { today } from './schedule';

  let { now, onback }: { now: number; onback: () => void } = $props();
  const day = $derived(today(C, now));

  function count(deckId: string, fresh: boolean): number {
    return day.now.filter((f) => {
      const card = C.cards.find((c) => c.id === f.card);
      if (card?.deck !== deckId) return false;
      const started = C.reviews.some((r) => r.card === f.card && r.side === f.side);
      return fresh ? !started : started;
    }).length;
  }
</script>

<div class="bar">
  <button type="button" class="nav" onclick={onback}>‹</button>
  <h1 class="grow">Stats</h1>
</div>
<p class="soft">Coming days, by deck.</p>
{#if C.decks.length === 0}
  <p class="empty">No decks yet</p>
{:else}
  <ul class="rows">
    {#each C.decks as deck (deck.id)}
      <li class="rowcard">
        <span class="body">
          <span class="front">{deck.name}</span>
          <span class="subline">{count(deck.id, false)} due · {count(deck.id, true)} new</span>
        </span>
      </li>
    {/each}
  </ul>
{/if}
