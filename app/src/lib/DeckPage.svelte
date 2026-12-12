<script lang="ts">
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import type { Chip, Part } from './browse';
  import { deckView, exportText } from './browse';
  import { consumeHoldClick, hold } from './hold';
  import { C, changeDirection, deleteCards, duplicateCards, relocateCards, startOver, useTemplate } from './store.svelte';
  import { deckPlaces } from './tree';
  import SelectDock from './SelectDock.svelte';
  import DeckImport from './DeckImport.svelte';

  let {
    deckId,
    now,
    notice = '',
    onsync,
    onback,
    onnew,
    oncram,
    onstudy,
    onnotice
  }: {
    deckId: string;
    now: number;
    notice?: string;
    onsync: () => void;
    onback: () => void;
    onnew: () => void;
    oncram: (ids: string[]) => void;
    onstudy: () => void;
    onnotice?: (text: string) => void;
  } = $props();

  let query = $state('');
  let chip = $state<Chip | null>(null);
  let selecting = $state(false);
  let picked = $state<string[]>([]);
  let menu = $state(false);
  let placing = $state<'move' | 'copy' | null>(null);
  let asking = $state(false);
  let templating = $state(false);
  let err = $state('');
  let seen = $state('');
  let importing = $state(false);

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const view = $derived(deckView(C, deckId, now, chip, query));
  const places = $derived(deckPlaces(C));
  const chips: { id: Chip; label: string }[] = [
    { id: 'new', label: 'New' },
    { id: 'due', label: 'Due' },
    { id: 'learned', label: 'Learned' },
    { id: 'unlearned', label: 'Unlearned' }
  ];

  $effect(() => {
    if (seen === deckId) return;
    seen = deckId;
    query = '';
    chip = null;
    clearPick();
  });

  function clearPick() {
    selecting = false;
    picked = [];
    menu = false;
    placing = null;
    asking = false;
    templating = false;
  }

  function begin(id: string) {
    selecting = true;
    if (!picked.includes(id)) picked = [...picked, id];
  }

  function toggle(id: string) {
    picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    if (picked.length === 0) selecting = false;
  }

  function activate(id: string) {
    if (consumeHoldClick()) return;
    if (selecting) toggle(id);
  }

  function selectAll() {
    picked = [...new Set([...picked, ...view.rows.map((r) => r.card.id)])];
    selecting = true;
  }

  function setChip(next: Chip) {
    chip = chip === next ? null : next;
  }

  async function run(work: () => Promise<void>) {
    err = '';
    try {
      await work();
      clearPick();
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }

  async function land(id: string) {
    if (placing === 'move') await run(() => relocateCards(picked, id));
    else await run(() => duplicateCards(picked, id));
  }

  function download() {
    const cards = picked.flatMap((id) => {
      const card = C.cards.find((c) => c.id === id);
      return card ? [card] : [];
    });
    const blob = new Blob([exportText(cards, C.parts)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safe = (deck?.name ?? 'cards').replace(/[^\w\- ]+/g, '').trim() || 'cards';
    a.href = url;
    a.download = `${safe}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    menu = false;
  }

  function tag(row: { tag: string; later: string }): string {
    if (row.tag === 'new') return 'New';
    if (row.tag === 'due') return 'Due now';
    if (row.tag === 'unlearned') return 'Unlearned';
    return row.later || 'Learned';
  }

  const heading = $derived.by(() => {
    const q = query.trim();
    const n = view.rows.length;
    if (chip && q) return `${chip[0].toUpperCase()}${chip.slice(1)} cards with “${q}”`;
    if (q) return n === 1 ? `1 card with “${q}”` : `${n} cards with “${q}”`;
    const noun = view.total === 1 ? '1 card' : `All ${view.total} cards`;
    return `${noun} · newest first`;
  });
</script>

{#snippet words(list: Part[])}
  {#each list as part, i (i)}
    {#if part.mark}<mark>{part.text}</mark>{:else}{part.text}{/if}
  {/each}
{/snippet}

<div class="library" class:withbar={selecting}>
  {#if selecting}
    <div class="pickhead">
      <button type="button" class="nav" aria-label="Stop selecting" onclick={clearPick}>×</button>
      <div class="grow">
        <strong>{picked.length} selected</strong>
        <div class="where">{deck?.name} · {view.total} cards</div>
      </div>
      <button type="button" class="btn quiet" onclick={selectAll}>Select all</button>
    </div>
  {:else}
    <div class="bar">
      <button type="button" class="nav" aria-label="Back" onclick={onback}>‹</button>
      <h2 class="grow">{deck?.name}</h2>
      <button type="button" class="btn quiet" onclick={onsync}>Sync</button>
      <button type="button" class="btn quiet" onclick={() => (importing = true)}>Import</button>
      <button type="button" class="icon" aria-label="New card" onclick={onnew}>+</button>
    </div>
  {/if}

  <p class="status" role="status">{notice}</p>
  {#if err}<p class="err" role="alert">{err}</p>{/if}

  <label class="search">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7"></circle>
      <path d="M20 20l-3.2-3.2"></path>
    </svg>
    <input bind:value={query} placeholder={'Search ' + view.total + ' cards'} aria-label="Search cards" />
    {#if query.trim()}<span class="found">{view.rows.length} found</span>{/if}
  </label>

  <div class="filters" role="group" aria-label="Filter cards">
    {#each chips as item (item.id)}
      {#if view.counts[item.id] > 0}
        <button type="button" class="filter" class:on={chip === item.id} aria-pressed={chip === item.id} onclick={() => setChip(item.id)}>
          {item.label} · {view.counts[item.id]}
        </button>
      {/if}
    {/each}
  </div>

  <p class="soft line">{heading}</p>
  {#if !selecting && view.counts.due > 0}
    <button type="button" class="btn study wide" onclick={onstudy}>Study {view.counts.due} due</button>
  {/if}

  {#if view.rows.length === 0}
    <p class="empty">{view.total === 0 ? 'No cards yet' : 'No cards match'}</p>
  {:else}
    <ul class="rows">
      {#each view.rows as row (row.card.id)}
        <li>
          <button
            type="button"
            class="rowcard"
            class:on={picked.includes(row.card.id)}
            aria-label={row.card.front}
            aria-pressed={selecting ? picked.includes(row.card.id) : undefined}
            use:hold={{ armed: !selecting, onhold: () => begin(row.card.id) }}
            onclick={() => activate(row.card.id)}
          >
            {#if selecting}
              <span class="check" class:on={picked.includes(row.card.id)} aria-hidden="true">{picked.includes(row.card.id) ? '✓' : ''}</span>
            {/if}
            <span class="body">
              {#if query.trim()}
                <span class="side" class:wash={row.front.some((p) => p.mark)}><span class="lab">Front</span> {@render words(row.front)}</span>
                <span class="side" class:wash={row.back.some((p) => p.mark)}><span class="lab">Back</span> {@render words(row.back)}</span>
              {:else}
                <span class="front">{row.card.front}</span>
                {#if row.card.back}<span class="subline">{row.card.back}</span>{/if}
              {/if}
            </span>
            <span class="tag {row.tag}">{tag(row)}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if chip}
    <p class="soft line">Tap a chip again to show all {view.total} cards.</p>
  {/if}
  {#if selecting && query.trim()}
    <p class="soft line">Picked cards stay picked when you change the search.</p>
  {/if}
</div>

{#if selecting}
  {#if menu}
    <div class="menu" role="menu">
      <button type="button" role="menuitem" onclick={() => run(() => startOver(picked))}>Start over (forget progress)</button>
      <button type="button" role="menuitem" onclick={() => run(() => changeDirection(picked))}>Change direction</button>
      <button type="button" role="menuitem" onclick={() => { menu = false; templating = true; }}>Change template</button>
      <button type="button" role="menuitem" onclick={download}>Export</button>
    </div>
  {/if}
  <SelectDock
    oncram={() => oncram(picked)}
    onmove={() => { menu = false; placing = 'move'; }}
    oncopy={() => { menu = false; placing = 'copy'; }}
    onmore={() => (menu = !menu)}
    ondelete={() => { menu = false; asking = true; }}
  />
{/if}

<Sheet open={placing !== null} onclose={() => (placing = null)} label={placing === 'copy' ? 'Copy to' : 'Move to'}>
  <p class="kicker">{placing === 'copy' ? 'Copy to a deck' : 'Move to a deck'}</p>
  {#each places as place (place.id)}
    <button type="button" class="place" onclick={() => land(place.id)}>
      <strong>{place.name}</strong>
      <span>{place.where}</span>
    </button>
  {/each}
</Sheet>

<Sheet open={templating} onclose={() => (templating = false)} label="Template">
  <p class="kicker">Template</p>
  {#each C.templates as item (item.id)}
    <button type="button" class="place" onclick={() => run(() => useTemplate(picked, item.id))}>
      <strong>{item.name}</strong>
    </button>
  {/each}
</Sheet>

<DeckImport
  bind:open={importing}
  {deckId}
  deckName={deck?.name ?? ''}
  ondone={(n) => onnotice?.(n === 1 ? '1 card added' : `${n} cards added`)}
/>

{#if asking}
  <div class="dim" role="presentation" onclick={() => (asking = false)}></div>
  <div class="dialog" role="dialog" aria-label="Delete">
    <h2>Delete {picked.length === 1 ? 'this card' : `${picked.length} cards`}?</h2>
    <div class="row">
      <button type="button" class="btn quiet" onclick={() => (asking = false)}>Cancel</button>
      <button type="button" class="btn danger" onclick={() => run(() => deleteCards(picked))}>Delete</button>
    </div>
  </div>
{/if}
