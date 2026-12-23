<script lang="ts">
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import CardFace from './CardFace.svelte';
  import type { MediaFile, Part, Side, Template } from './cards';
  import { newId } from './cards';
  import { applyTemplatePick, defaultPart, sortLayers } from './layout';
  import { C, saveCard, saveTemplate } from './store.svelte';
  import SoundSheet from './SoundSheet.svelte';
  import { ensureMediaUrl, mediaSrc, putMediaBase64, putMediaFile } from './mine.svelte';

  let { deckId, ondone, oncancel }: { deckId: string; ondone: () => void; oncancel: () => void } = $props();

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const draftId = newId();
  const lastBoth = $derived(C.cards.length ? C.cards[C.cards.length - 1].both : false);

  let both = $state(false);
  let ready = false;
  let side = $state<Side>('f');
  let parts = $state<Part[]>([]);
  let values = $state<Record<string, string>>({});
  let templateId = $state('');
  let picked = $state('');
  let adding = $state(false);
  let picking = $state(false);
  let savingTpl = $state(false);
  let tplName = $state('');
  let kind = $state<Part['kind']>('text');
  let partName = $state('');
  let partSide = $state<Side>('f');
  let err = $state('');
  let files = $state<MediaFile[]>([]);
  let soundFor = $state('');

  const sharedTemplates = $derived(C.templates.filter((t) => !t.id.endsWith(':basic')).sort((a, b) => a.name.localeCompare(b.name)));

  $effect(() => {
    if (ready) return;
    const tpl = deck?.template ? C.templates.find((t) => t.id === deck.template) : undefined;
    if (tpl) {
      const seeded = applyTemplatePick(draftId, tpl, C.parts, Date.now());
      parts = seeded.parts;
      values = seeded.values;
      templateId = seeded.templateId;
      both = tpl.both === true ? seeded.both : lastBoth;
      picked = parts[0]?.id ?? '';
      side = 'f';
    } else {
      both = lastBoth;
    }
    ready = true;
  });

  const card = $derived({
    id: draftId,
    deck: deckId,
    template: templateId,
    front: '',
    back: '',
    both,
    mod: 0,
    values
  });

  const pickedPart = $derived(parts.find((p) => p.id === picked));
  const inputParts = $derived(
    sortLayers(parts).filter((p) => p.kind === 'text' || p.kind === 'cloze' || p.kind === 'hint' || p.kind === 'picture' || p.kind === 'sound')
  );
  const filled = $derived(
    Object.values(values).some((v) => v.trim() && !v.startsWith('img:') && !v.startsWith('snd:')) ||
      Object.values(values).some((v) => v.startsWith('img:') || v.startsWith('snd:'))
  );

  function patchPart(id: string, patch: Partial<Part>) {
    parts = parts.map((p) => (p.id === id ? { ...p, ...patch } : p));
  }

  function remove(id: string) {
    parts = parts.filter((p) => p.id !== id);
    const next = { ...values };
    delete next[id];
    values = next;
    if (picked === id) picked = '';
  }

  function addPart(e: SubmitEvent) {
    e.preventDefault();
    const name = partName.trim().slice(0, 40);
    if (!name) return;
    const now = Date.now();
    const row = defaultPart({ card: draftId }, name, kind, partSide, now, parts.length);
    parts = [...parts, row];
    if (kind === 'text' || kind === 'cloze' || kind === 'hint') values = { ...values, [row.id]: '' };
    picked = row.id;
    side = partSide;
    adding = false;
    partName = '';
  }

  function pickTemplate(t: Template) {
    const now = Date.now();
    const applied = applyTemplatePick(draftId, t, C.parts, now);
    parts = applied.parts;
    values = applied.values;
    both = applied.both;
    templateId = applied.templateId;
    picking = false;
    picked = parts[0]?.id ?? '';
    side = 'f';
  }

  function bring(delta: number) {
    if (!pickedPart) return;
    const max = Math.max(...parts.map((p) => p.z), 0);
    const z = Math.max(0, Math.min(max + 1, pickedPart.z + delta));
    patchPart(picked, { z });
  }

  async function keepFile(partId: string, prefix: 'img' | 'snd', e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 4_000_000) {
      err = 'That file is too big.';
      return;
    }
    const id = `${prefix}:${newId()}`;
    const mime = (file.type || (prefix === 'img' ? 'image/jpeg' : 'audio/mpeg')).split(';')[0];
    try {
      await putMediaFile(id, mime, file);
    } catch (e) {
      err = (e as Error).message || "That file couldn't be added.";
      return;
    }
    files = [...files, { id, mime, name: file.name || 'file', data: '', mod: Date.now() }];
    values = { ...values, [partId]: id };
    err = '';
  }

  async function useSound(file: { mime: string; name: string; data: string }) {
    const id = `snd:${newId()}`;
    try {
      await putMediaBase64(id, file.mime, file.data);
    } catch (e) {
      err = (e as Error).message || "That sound couldn't be added.";
      soundFor = '';
      return;
    }
    files = [...files, { id, mime: file.mime, name: file.name, data: '', mod: Date.now() }];
    values = { ...values, [soundFor]: id };
    soundFor = '';
  }

  function fileLabel(partId: string): string {
    const id = values[partId];
    return files.find((f) => f.id === id)?.name ?? C.media.find((f) => f.id === id)?.name ?? '';
  }

  function picUrl(partId: string): string {
    const id = values[partId];
    const file = files.find((f) => f.id === id);
    if (!file || !file.mime.startsWith('image/')) return '';
    ensureMediaUrl(file);
    return mediaSrc(file);
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    try {
      await saveCard(deckId, draftId, templateId, values, both, parts, files);
      ondone();
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }

  async function keepTemplate(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    try {
      await saveTemplate(tplName, both, parts);
      savingTpl = false;
      tplName = '';
    } catch (e) {
      err = (e as Error).message || "Couldn't save the template.";
    }
  }
</script>

<div class="bar">
  <button type="button" class="nav" onclick={oncancel}>‹</button>
  <h2 class="grow">{deck?.name}</h2>
</div>

<form class="maker maker-pad" aria-label="New card" onsubmit={save}>
  <div class="preview">
    <div class="sides">
      <button type="button" class="sidepick" class:on={side === 'f'} onclick={() => (side = 'f')}>Front</button>
      <button type="button" class="sidepick" class:on={side === 'b'} onclick={() => (side = 'b')}>Back</button>
    </div>
    <div class="stagebox make-stage">
      <CardFace
        {card}
        {side}
        {parts}
        media={files}
        editing
        {picked}
        onpick={(id) => (picked = id)}
        onmove={(id, x, y) => patchPart(id, { x, y })}
        onresize={(id, w, h) => patchPart(id, { w, h })}
        onremove={remove}
      />
    </div>
    {#if pickedPart}
      <div class="laytools" aria-label="Part layout">
        <div class="row tight">
          {#each ['left', 'center', 'right'] as align (align)}
            <button type="button" class="btn mini" class:quiet={pickedPart.align !== align} onclick={() => patchPart(picked, { align: align as Part['align'] })}>{align}</button>
          {/each}
        </div>
        <label class="slider">
          Size
          <input type="range" min="0.7" max="2" step="0.1" value={pickedPart.scale} oninput={(e) => patchPart(picked, { scale: Number((e.currentTarget as HTMLInputElement).value) })} />
        </label>
        <div class="row tight">
          <button type="button" class="btn mini quiet" onclick={() => bring(-1)}>Back</button>
          <button type="button" class="btn mini quiet" onclick={() => bring(1)}>Front</button>
        </div>
      </div>
    {/if}
    <div class="row tight">
      <button type="button" class="textbtn" onclick={() => (adding = true)}>Add a part</button>
      <button type="button" class="textbtn" onclick={() => (picking = true)}>Use a template</button>
    </div>
  </div>

  {#each inputParts as part (part.id)}
    {#if part.kind === 'text' || part.kind === 'cloze' || part.kind === 'hint'}
      <label class="field">
        {part.name}
        <textarea bind:value={values[part.id]} placeholder={part.kind === 'cloze' ? 'Use [[word]] for blanks' : ''}></textarea>
      </label>
    {:else if part.kind === 'picture'}
      <div class="filerow">
        <label class="filebtn">
          <input class="sr" type="file" accept="image/png,image/jpeg,image/gif,image/webp" onchange={(e) => keepFile(part.id, 'img', e)} />
          {#if picUrl(part.id)}<img alt="" src={picUrl(part.id)} />{/if}
          <span>{fileLabel(part.id) || part.name}</span>
        </label>
        <label class="filebtn cam">
          <input class="sr" type="file" accept="image/*" capture="environment" onchange={(e) => keepFile(part.id, 'img', e)} />
          <span>Camera</span>
        </label>
      </div>
    {:else if part.kind === 'sound'}
      <button type="button" class="filebtn" onclick={() => (soundFor = part.id)}>
        <span>{fileLabel(part.id) || part.name}</span>
      </button>
    {/if}
  {/each}

  <button type="button" class="switch" class:on={both} role="switch" aria-checked={both} onclick={() => (both = !both)}>
    <span>Both ways</span>
    <i></i>
  </button>

  <button type="button" class="textbtn" onclick={() => (savingTpl = true)} disabled={!parts.length}>Save as template</button>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="savebar flow">
    <button type="submit" class="btn" disabled={!filled}>Save</button>
    <button type="button" class="btn quiet" onclick={oncancel}>Cancel</button>
  </div>
</form>

<Sheet open={adding} onclose={() => (adding = false)} label="Add a part">
  <form onsubmit={addPart}>
    <div class="row">
      {#each [
        ['text', 'Text'],
        ['cloze', 'Cloze'],
        ['hint', 'Hint'],
        ['picture', 'Picture'],
        ['sound', 'Sound']
      ] as item (item[0])}
        <button type="button" class="btn" class:quiet={kind !== item[0]} onclick={() => (kind = item[0] as Part['kind'])}>{item[1]}</button>
      {/each}
    </div>
    <label>
      Name
      <input bind:value={partName} autocomplete="off" />
    </label>
    <div class="row">
      <button type="button" class="btn" class:quiet={partSide !== 'f'} onclick={() => (partSide = 'f')}>Front</button>
      <button type="button" class="btn" class:quiet={partSide !== 'b'} onclick={() => (partSide = 'b')}>Back</button>
    </div>
    <button type="submit" class="btn" disabled={!partName.trim()}>Add</button>
  </form>
</Sheet>

<Sheet open={picking} onclose={() => (picking = false)} label="Template">
  <p class="kicker">Start from a saved layout</p>
  {#each sharedTemplates as item (item.id)}
    <button type="button" class="place" onclick={() => pickTemplate(item)}>
      <strong>{item.name}</strong>
      {#if item.both}<span>Both ways</span>{/if}
    </button>
  {/each}
  {#if !sharedTemplates.length}
    <p class="soft">No templates yet. Lay out parts, then choose Save as template.</p>
  {/if}
</Sheet>

<Sheet open={savingTpl} onclose={() => (savingTpl = false)} label="Save template">
  <form onsubmit={keepTemplate}>
    <label>
      Name
      <input bind:value={tplName} autocomplete="off" />
    </label>
    <p class="soft">Templates are shared across decks. Cards keep their own copy.</p>
    <button type="submit" class="btn" disabled={!tplName.trim()}>Save template</button>
  </form>
</Sheet>

<Sheet open={!!soundFor} onclose={() => (soundFor = '')} label="Sound">
  <SoundSheet onuse={useSound} />
</Sheet>

<style>
  .maker-pad {
    padding-bottom: calc(24px + env(safe-area-inset-bottom));
  }
  .make-stage {
    aspect-ratio: 3 / 4;
    width: min(100%, 280px);
    margin: 0 auto;
    min-height: unset;
    padding: 20px 12px 24px;
  }
  .laytools {
    display: grid;
    gap: 8px;
    margin: 8px 0 4px;
    padding: 10px 12px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--accent-soft) 35%, var(--card-solid));
  }
  .row.tight {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .btn.mini {
    min-height: 36px;
    padding: 6px 10px;
    font-size: 13px;
  }
  .slider {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--soft);
  }
  .filerow {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
    margin-bottom: 12px;
  }
  .filebtn.cam {
    width: auto;
    min-width: 88px;
    justify-content: center;
  }
  .savebar.flow {
    position: static;
    padding-top: 16px;
    background: transparent;
  }
</style>