<script lang="ts">
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import { saveFile } from '@fuwa/core/native';
  import { C, cardsIn, importCards } from './store.svelte';
  import { aiImportPrompt, isDuplicateFront, normalizeFront, parseImportText } from './textImport';
  import { exportText } from './browse';

  let {
    open = $bindable(false),
    deckId,
    deckName = '',
    ondone
  }: {
    open?: boolean;
    deckId: string;
    deckName?: string;
    ondone: (count: number) => void;
  } = $props();

  let raw = $state('');
  let countWanted = $state('');
  let skipDupes = $state(true);
  let err = $state('');
  let busy = $state(false);
  let copied = $state(false);
  let exportMsg = $state('');

  const existing = $derived(cardsIn(deckId));
  const parsed = $derived(parseImportText(raw));
  const rows = $derived.by(() => {
    const seen = new Set(existing.map((c) => normalizeFront(c.front)));
    return parsed.cards.map((card, index) => {
      const dupe = card.front ? isDuplicateFront(card.front, existing) || seen.has(normalizeFront(card.front)) : false;
      if (card.front && !dupe) seen.add(normalizeFront(card.front));
      return { index, card, dupe };
    });
  });
  const toAdd = $derived(rows.filter((r) => !(skipDupes && r.dupe)).map((r) => r.card));
  const dupeCount = $derived(rows.filter((r) => r.dupe).length);

  $effect(() => {
    if (!open) {
      raw = '';
      countWanted = '';
      err = '';
      copied = false;
      exportMsg = '';
      skipDupes = true;
    }
  });

  async function copyPrompt() {
    const n = parseInt(countWanted, 10);
    const text = aiImportPrompt({ deckName: deckName || undefined, count: Number.isFinite(n) && n > 0 ? n : undefined });
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      err = 'Could not copy. Select the text in the prompt and copy it yourself.';
    }
  }

  function openFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.md,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        raw = await file.text();
        err = '';
      } catch {
        err = 'Could not read that file.';
      }
    };
    input.click();
  }

  async function add() {
    if (!toAdd.length) return;
    busy = true;
    err = '';
    try {
      const n = await importCards(deckId, toAdd);
      open = false;
      ondone(n);
    } catch (e) {
      err = (e as Error).message || "Couldn't add cards.";
    } finally {
      busy = false;
    }
  }

  async function exportDeck() {
    exportMsg = '';
    err = '';
    const safe = (deckName || 'deck').replace(/[^\w\- ]+/g, '').trim() || 'deck';
    const where = await saveFile(`${safe}-import.txt`, exportText(existing, C.parts));
    if (where) exportMsg = `Saved to ${where}`;
    else err = 'Could not save the file.';
  }
</script>

<Sheet {open} onclose={() => (open = false)} label="Import from text">
  <p class="kicker">Paste AI output</p>
  <p class="soft line">Copy a prompt into any chat, paste the reply here, and preview before adding cards.</p>

  <div class="import-tools">
    <label class="count-field">
      <span>Cards in prompt</span>
      <input type="number" min="1" max="500" placeholder="10" bind:value={countWanted} />
    </label>
    <button type="button" class="btn quiet" onclick={copyPrompt}>{copied ? 'Copied!' : 'Copy AI prompt'}</button>
    <button type="button" class="btn quiet" onclick={openFile}>Open .txt file</button>
    {#if existing.length}
      <button type="button" class="btn quiet" onclick={exportDeck}>Export deck text</button>
    {/if}
  </div>

  <textarea class="import-paste" bind:value={raw} rows="10" placeholder="Q: …&#10;A: …" aria-label="Card text to import"></textarea>

  {#if parsed.issues.length}
    <div class="import-warn" role="status">
      <p class="soft line">{parsed.issues.length} line{parsed.issues.length === 1 ? '' : 's'} could not be parsed:</p>
      <ul>
        {#each parsed.issues.slice(0, 5) as issue (issue.line + issue.text)}
          <li><span class="lab">Line {issue.line}</span> {issue.reason} — “{issue.text}”</li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if rows.length}
    <p class="soft line">{rows.length} card{rows.length === 1 ? '' : 's'} found{#if dupeCount}, {dupeCount} duplicate{dupeCount === 1 ? '' : 's'}{/if}.</p>
    <label class="dupe-toggle">
      <input type="checkbox" bind:checked={skipDupes} />
      Skip duplicates (same front as a card already in this deck)
    </label>
    <ul class="import-preview">
      {#each rows as row (row.index)}
        <li class:dupe={row.dupe}>
          <span class="front">{row.card.front || '—'}</span>
          {#if row.card.back}<span class="subline">{row.card.back}</span>{/if}
          {#if row.dupe}<span class="tag unlearned">Duplicate</span>{/if}
        </li>
      {/each}
    </ul>
  {:else if raw.trim()}
    <p class="empty">No cards yet — check the format (Q: / A:).</p>
  {/if}

  {#if exportMsg}<p class="soft line" role="status">{exportMsg}</p>{/if}
  {#if err}<p class="err" role="alert">{err}</p>{/if}

  <button type="button" class="btn wide" disabled={!toAdd.length || busy} onclick={add}>
    {busy ? 'Adding…' : `Add ${toAdd.length} card${toAdd.length === 1 ? '' : 's'}`}
  </button>
</Sheet>

<style>
  .import-tools {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-end;
    margin-bottom: 12px;
  }
  .count-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.82rem;
    color: var(--soft);
    min-width: 7rem;
  }
  .count-field input {
    width: 100%;
  }
  .import-paste {
    width: 100%;
    min-height: 10rem;
    resize: vertical;
    font-family: var(--body);
    margin-bottom: 12px;
  }
  .import-warn ul {
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.9rem;
  }
  .import-warn .lab {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--soft);
  }
  .dupe-toggle {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 0.92rem;
    margin-bottom: 10px;
    cursor: pointer;
  }
  .import-preview {
    list-style: none;
    margin: 0 0 16px;
    padding: 0;
    max-height: 14rem;
    overflow: auto;
    border: 1px solid var(--rule);
    border-radius: 12px;
  }
  .import-preview li {
    padding: 10px 12px;
    border-bottom: 1px solid var(--rule);
    display: flex;
    flex-direction: column;
    gap: 2px;
    position: relative;
  }
  .import-preview li:last-child {
    border-bottom: 0;
  }
  .import-preview li.dupe {
    opacity: 0.72;
  }
  .import-preview .tag {
    position: absolute;
    right: 10px;
    top: 10px;
    font-size: 0.72rem;
  }
</style>