<script lang="ts">
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import { today } from './schedule';
  import { consumeHoldClick, hold } from './hold';
  import {
    C,
    addDeck,
    addFolder,
    cardsIn,
    copyItems,
    deleteItems,
    moveItems,
    renameItem
  } from './store.svelte';
  import { crumbs, decksIn, decksUnder, folderPlaces, foldersIn } from './tree';
  import SelectDock from './SelectDock.svelte';

  let {
    folderId = $bindable(''),
    now,
    onsync,
    onstudy,
    onopen,
    oncram,
    onstats,
    onsettings
  }: {
    folderId?: string;
    now: number;
    onsync: () => void;
    onstudy: (only: string[] | null) => void;
    onopen: (deckId: string, notice?: string) => void;
    oncram: (ids: string[]) => void;
    onstats: () => void;
    onsettings: () => void;
  } = $props();
  let selecting = $state(false);
  let picked = $state<string[]>([]);
  let adding = $state(false);
  let step = $state<'pick' | 'deck' | 'folder'>('pick');
  let name = $state('');
  let placing = $state<'move' | 'copy' | null>(null);
  let renaming = $state(false);
  let draft = $state('');
  let asking = $state(false);
  let menu = $state(false);
  let err = $state('');

  const day = $derived(today(C, now));
  const folder = $derived(C.folders.find((f) => f.id === folderId));
  const childFolders = $derived(foldersIn(C, folderId));
  const childDecks = $derived(decksIn(C, folderId));
  const trail = $derived(crumbs(C, folderId));
  const pickedFolders = $derived(picked.filter((id) => C.folders.some((f) => f.id === id)));
  const pickedDecks = $derived(picked.filter((id) => C.decks.some((d) => d.id === id)));

  function cramPicked() {
    const decks = new Set(pickedDecks);
    for (const id of pickedFolders) for (const deck of decksUnder(C, id)) decks.add(deck);
    oncram(C.cards.filter((c) => decks.has(c.deck)).map((c) => c.id));
  }
  const places = $derived(folderPlaces(C, placing === 'move' ? pickedFolders : []));
  const here = $derived(decksUnder(C, folderId));
  const dueHere = $derived(faces(here, 'due') + faces(here, 'fresh'));
  const minutes = $derived(Math.max(1, Math.round(day.now.length / 5)));
  const countLine = $derived(
    day.now.length === 1 ? `1 card · about ${minutes} min` : `${day.now.length} cards · about ${minutes} min`
  );

  $effect(() => {
    if (folderId && !C.folders.some((f) => f.id === folderId)) {
      folderId = '';
      clearPick();
    }
  });

  function faces(deckIds: string[], kind: 'due' | 'fresh'): number {
    const allow = new Set(deckIds);
    return day.now.filter((f) => {
      const card = C.cards.find((c) => c.id === f.card);
      if (!card || !allow.has(card.deck)) return false;
      const started = C.reviews.some((r) => r.card === f.card && r.side === f.side);
      return kind === 'due' ? started : !started;
    }).length;
  }

  function blurb(id: string): string {
    const subs = foldersIn(C, id).length;
    const decks = decksIn(C, id).length;
    const n = subs > 0 ? subs : decks;
    const word = subs > 0 ? (n === 1 ? 'folder' : 'folders') : n === 1 ? 'deck' : 'decks';
    const due = faces(decksUnder(C, id), 'due');
    const fresh = faces(decksUnder(C, id), 'fresh');
    const tail =
      due === 0 && fresh === 0 ? 'all done' : [due ? `${due} due` : '', fresh ? `${fresh} new` : ''].filter(Boolean).join(' · ');
    return `${n} ${word} · ${tail}`;
  }

  function clearPick() {
    selecting = false;
    picked = [];
    menu = false;
    placing = null;
    renaming = false;
    asking = false;
  }

  function go(id: string) {
    folderId = id;
    clearPick();
  }

  function up() {
    go(folder?.parent ?? '');
  }

  function begin(id: string) {
    selecting = true;
    if (!picked.includes(id)) picked = [...picked, id];
  }

  function toggle(id: string) {
    picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    if (picked.length === 0) selecting = false;
  }

  function activate(id: string, open: () => void) {
    if (consumeHoldClick()) return;
    if (selecting) toggle(id);
    else open();
  }

  function selectAll() {
    const ids = [...childFolders.map((f) => f.id), ...childDecks.map((d) => d.id)];
    picked = [...new Set([...picked, ...ids])];
    selecting = true;
  }

  function openAdd() {
    step = 'pick';
    name = '';
    err = '';
    adding = true;
  }

  async function saveNew(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    try {
      if (step === 'deck') {
        const deck = await addDeck(name, folderId);
        adding = false;
        onopen(deck.id, 'Deck saved');
      } else {
        await addFolder(folderId, name);
        adding = false;
      }
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }

  async function land(dest: string) {
    const place = places.find((p) => p.id === dest);
    if (!place || place.disabled) return;
    err = '';
    try {
      if (placing === 'move') await moveItems(pickedFolders, pickedDecks, dest);
      else await copyItems(pickedFolders, pickedDecks, dest);
      clearPick();
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }

  async function saveRename(e: SubmitEvent) {
    e.preventDefault();
    const id = picked[0];
    if (!id) return;
    err = '';
    try {
      await renameItem(id, draft);
      renaming = false;
      clearPick();
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }

  async function remove() {
    err = '';
    try {
      await deleteItems(pickedFolders, pickedDecks);
      asking = false;
      clearPick();
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }

  function askRename() {
    const id = picked[0];
    const item = C.folders.find((f) => f.id === id) ?? C.decks.find((d) => d.id === id);
    if (!item) return;
    draft = item.name;
    menu = false;
    renaming = true;
  }

  const one = $derived(C.folders.find((f) => f.id === picked[0]) ?? C.decks.find((d) => d.id === picked[0]));
  const deleteText = $derived(
    picked.length === 1
      ? C.folders.some((f) => f.id === picked[0])
        ? `Delete ${one?.name ?? 'this folder'} and everything in it?`
        : `Delete ${one?.name ?? 'this deck'}?`
      : `Delete ${picked.length} items?`
  );
</script>

<div class="library" class:withbar={selecting || !!folderId}>
  {#if selecting}
    <div class="pickhead">
      <button type="button" class="nav" aria-label="Stop selecting" onclick={clearPick}>×</button>
      <div class="grow">
        <strong>{picked.length} selected</strong>
        <div class="where">{trail.map((c) => c.name).join(' · ')}</div>
      </div>
      <button type="button" class="btn quiet" onclick={selectAll}>Select all</button>
    </div>
  {:else}
    <div class="bar">
      {#if folder}
        <button type="button" class="nav" aria-label="Back" onclick={up}>‹</button>
      {/if}
      <h1 class="grow">{folder ? folder.name : 'Fuwa Cards'}</h1>
      {#if !folder}<span class="ver">{__APP_VERSION__}</span>{/if}
      <button type="button" class="btn quiet" onclick={onsync}>Sync</button>
      <button type="button" class="icon" aria-label="Add" onclick={openAdd}>+</button>
    </div>
    {#if !folder}
      <div class="row">
        <button type="button" class="btn quiet" onclick={onstats}>Stats</button>
        <button type="button" class="btn quiet" onclick={onsettings}>Settings</button>
      </div>
    {/if}
  {/if}

  {#if err}<p class="err" role="alert">{err}</p>{/if}

  {#if !folder && C.cards.length > 0}
    <section class="today" aria-label="Today">
      <div class="kicker">Today</div>
      <p class="num">{day.now.length}</p>
      {#if day.now.length === 0}
        <p class="soft">{day.later > 0 ? (day.later === 1 ? '1 card later today' : `${day.later} cards later today`) : "You're caught up"}</p>
      {:else}
        <p class="soft">{countLine}</p>
        <div class="chips">
          {#if day.review > 0}<span class="chip review">{day.review} {day.review === 1 ? 'review' : 'reviews'}</span>{/if}
          {#if day.fresh > 0}<span class="chip fresh">{day.fresh} new</span>{/if}
        </div>
        <button type="button" class="btn study" onclick={() => onstudy(null)}>Study</button>
      {/if}
    </section>
  {/if}

  {#if folder}
    <nav class="crumbs" aria-label="Folders">
      {#each trail as c, i (c.id)}
        {#if i > 0}<span aria-hidden="true">›</span>{/if}
        {#if i < trail.length - 1}
          <button type="button" onclick={() => go(c.id)}>{c.name}</button>
        {:else}
          <span>{c.name}</span>
        {/if}
      {/each}
    </nav>
  {/if}

  {#if childFolders.length > 0}
    <p class="kicker section">Folders</p>
    <div class="tiles">
      {#each childFolders as f (f.id)}
        <button
          type="button"
          class="tile folder"
          class:on={picked.includes(f.id)}
          aria-label={f.name}
          aria-pressed={selecting ? picked.includes(f.id) : undefined}
          use:hold={{ armed: !selecting, onhold: () => begin(f.id) }}
          onclick={() => activate(f.id, () => go(f.id))}
        >
          {#if selecting}<span class="check" class:on={picked.includes(f.id)} aria-hidden="true">{picked.includes(f.id) ? '✓' : ''}</span>{/if}
          <svg class="glyph" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M3 7h6l2 2h10v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5V7z"></path>
          </svg>
          <span class="name">{f.name}</span>
          <span class="meta">{blurb(f.id)}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if childDecks.length > 0}
    <p class="kicker section">Decks</p>
    <div class="tiles">
      {#each childDecks as d (d.id)}
        {@const due = faces([d.id], 'due')}
        {@const fresh = faces([d.id], 'fresh')}
        <button
          type="button"
          class="tile"
          class:on={picked.includes(d.id)}
          aria-label={d.name}
          aria-pressed={selecting ? picked.includes(d.id) : undefined}
          use:hold={{ armed: !selecting, onhold: () => begin(d.id) }}
          onclick={() => activate(d.id, () => onopen(d.id))}
        >
          {#if selecting}<span class="check" class:on={picked.includes(d.id)} aria-hidden="true">{picked.includes(d.id) ? '✓' : ''}</span>{/if}
          {#if due > 0}<span class="badge">{due}</span>{:else}<span class="meta">All done</span>{/if}
          <span class="name">{d.name}</span>
          <span class="meta">{cardsIn(d.id).length} cards{fresh > 0 ? ` · ${fresh} new` : ''}</span>
        </button>
      {/each}
    </div>
  {/if}

  {#if childFolders.length === 0 && childDecks.length === 0}
    <p class="empty">{folder ? 'Nothing here yet' : 'No decks yet'}</p>
  {/if}
</div>

{#if selecting}
  {#if menu}
    <div class="menu" role="menu">
      <button type="button" role="menuitem" onclick={askRename}>Rename</button>
    </div>
  {/if}
  <SelectDock
    more={picked.length === 1}
    oncram={cramPicked}
    onmove={() => (placing = 'move')}
    oncopy={() => (placing = 'copy')}
    onmore={() => (menu = !menu)}
    ondelete={() => (asking = true)}
  />
{:else if folder}
  <div class="studybar">
    <button
      type="button"
      class="btn study"
      disabled={dueHere === 0}
      aria-label="Study {folder.name}, {dueHere} due"
      onclick={() => onstudy(here)}
    >
      <span class="studybar-lead">Study</span>
      <span class="studybar-name">{folder.name}</span>
      <span class="studybar-due">· {dueHere}</span>
    </button>
    <button type="button" class="btn quiet" onclick={() => oncram(C.cards.filter((c) => here.includes(c.deck)).map((c) => c.id))}>Cram</button>
  </div>
{/if}

<Sheet open={adding} onclose={() => (adding = false)} label={step === 'pick' ? 'Add' : step === 'deck' ? 'New deck' : 'New folder'}>
  {#if step === 'pick'}
    <p class="kicker">Add to {folder ? folder.name : 'Home'}</p>
    <button type="button" class="choice" aria-label="Deck" onclick={() => (step = 'deck')}>
      <strong>Deck</strong>
      <span>Cards you study together</span>
    </button>
    <button type="button" class="choice" aria-label="Folder" onclick={() => (step = 'folder')}>
      <strong>Folder</strong>
      <span>Nests decks and other folders</span>
    </button>
  {:else}
    <form onsubmit={saveNew}>
      <label>
        {step === 'deck' ? 'Deck name' : 'Folder name'}
        <input bind:value={name} autocomplete="off" />
      </label>
      {#if err}<p class="err" role="alert">{err}</p>{/if}
      <div class="row">
        <button type="submit" class="btn" disabled={!name.trim()}>{step === 'deck' ? 'Save deck' : 'Save folder'}</button>
        <button type="button" class="btn quiet" onclick={() => (step = 'pick')}>Back</button>
      </div>
    </form>
  {/if}
</Sheet>

<Sheet open={placing !== null} onclose={() => (placing = null)} label={placing === 'copy' ? 'Copy to' : 'Move to'}>
  <p class="kicker">{placing === 'copy' ? 'Copy to' : 'Move to'}</p>
  {#each places as place (place.id)}
    <button type="button" class="place" style:padding-left="{16 + place.depth * 16}px" disabled={place.disabled} onclick={() => land(place.id)}>
      {place.name}
    </button>
  {/each}
</Sheet>

{#if renaming}
  <div class="dim" role="presentation" onclick={() => (renaming = false)}></div>
  <form class="dialog" aria-label="Rename" onsubmit={saveRename}>
    <h2>Rename {C.folders.some((f) => f.id === picked[0]) ? 'folder' : 'deck'}</h2>
    <input bind:value={draft} aria-label="Name" />
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div class="row">
      <button type="button" class="btn quiet" onclick={() => (renaming = false)}>Cancel</button>
      <button type="submit" class="btn" disabled={!draft.trim()}>Save</button>
    </div>
  </form>
{/if}

{#if asking}
  <div class="dim" role="presentation" onclick={() => (asking = false)}></div>
  <div class="dialog" role="dialog" aria-label="Delete">
    <h2>{deleteText}</h2>
    <div class="row">
      <button type="button" class="btn quiet" onclick={() => (asking = false)}>Cancel</button>
      <button type="button" class="btn danger" onclick={remove}>Delete</button>
    </div>
  </div>
{/if}
