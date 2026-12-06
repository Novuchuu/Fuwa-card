<script lang="ts">
  import Sheet from '@fuwa/core/ui/Sheet.svelte';
  import CardFace from './CardFace.svelte';
  import type { MediaFile, Part, Side } from './cards';
  import { newId } from './cards';
  import { C, saveCard } from './store.svelte';
  import SoundSheet from './SoundSheet.svelte';

  let { deckId, ondone, oncancel }: { deckId: string; ondone: () => void; oncancel: () => void } = $props();

  const deck = $derived(C.decks.find((d) => d.id === deckId));
  const last = $derived(C.cards.length ? C.cards[C.cards.length - 1].both : false);

  let both = $state(false);
  let ready = $state(false);
  let locked = $state(true);
  let side = $state<Side>('f');
  let parts = $state<Part[]>([]);
  let values = $state<Record<string, string>>({});
  let adding = $state(false);
  let kind = $state<Part['kind']>('text');
  let partName = $state('');
  let partSide = $state<Side>('f');
  let err = $state('');
  let files = $state<MediaFile[]>([]);
  let soundFor = $state('');

  $effect(() => {
    if (ready || !deck) return;
    both = last;
    const next = C.parts.filter((p) => p.template === deck.template).map((p) => ({ ...p }));
    parts = next;
    const filled: Record<string, string> = {};
    for (const part of next) if (part.kind === 'text') filled[part.id] = '';
    values = filled;
    ready = true;
  });

  const card = $derived({
    id: 'draft',
    deck: deckId,
    template: deck?.template ?? '',
    front: '',
    back: '',
    both,
    mod: 0,
    values
  });
  const fields = $derived(parts.filter((p) => p.kind === 'text'));
  const filled = $derived(
    fields.some((p) => (values[p.id] || '').trim()) || Object.values(values).some((v) => v.startsWith('img:') || v.startsWith('snd:'))
  );

  function remove(id: string) {
    parts = parts.filter((p) => p.id !== id);
    const next = { ...values };
    delete next[id];
    values = next;
  }

  function addPart(e: SubmitEvent) {
    e.preventDefault();
    const name = partName.trim().slice(0, 40);
    if (!name || !deck) return;
    const id = newId();
    parts = [
      ...parts,
      { id, template: deck.template, name, kind, side: partSide, x: 8, y: kind === 'line' ? 50 : 12 + parts.length * 8, w: 84, h: kind === 'line' ? 4 : 18, mod: Date.now() }
    ];
    if (kind === 'text') values = { ...values, [id]: '' };
    side = partSide;
    adding = false;
    partName = '';
  }

  async function keepFile(partId: string, prefix: 'img' | 'snd', e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 4_000_000) {
      err = 'That file is too big.';
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.readAsDataURL(file);
    });
    const id = `${prefix}:${newId()}`;
    const mime = (file.type || (prefix === 'img' ? 'image/jpeg' : 'audio/mpeg')).split(';')[0];
    files = [...files, { id, mime, name: file.name || 'file', data, mod: Date.now() }];
    values = { ...values, [partId]: id };
    err = '';
  }

  function useSound(file: { mime: string; name: string; data: string }) {
    const id = `snd:${newId()}`;
    files = [...files, { id, mime: file.mime, name: file.name, data: file.data, mod: Date.now() }];
    values = { ...values, [soundFor]: id };
    soundFor = '';
  }

  function fileLabel(partId: string): string {
    const id = values[partId];
    return files.find((f) => f.id === id)?.name ?? '';
  }

  function picUrl(partId: string): string {
    const id = values[partId];
    const file = files.find((f) => f.id === id);
    return file && file.mime.startsWith('image/') ? `data:${file.mime};base64,${file.data}` : '';
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    err = '';
    try {
      await saveCard(deckId, values, both, parts, files);
      ondone();
    } catch (e) {
      err = (e as Error).message || "Couldn't save.";
    }
  }
</script>

<div class="bar">
  <button type="button" class="nav" onclick={oncancel}>‹</button>
  <h2 class="grow">{deck?.name}</h2>
</div>

<form class="maker" aria-label="New card" onsubmit={save}>
  <div class="preview">
    <button type="button" class="lock" aria-label={locked ? 'Unlock' : 'Lock'} onclick={() => (locked = !locked)}>
      {#if locked}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>
      {:else}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 7.5-2"></path></svg>
      {/if}
    </button>
    <div class="sides">
      <button type="button" class="sidepick" class:on={side === 'f'} onclick={() => (side = 'f')}>Front</button>
      <button type="button" class="sidepick" class:on={side === 'b'} onclick={() => (side = 'b')}>Back</button>
    </div>
    <div class="stagebox">
      {#if locked}
        <CardFace {card} {side} {parts} media={files} />
      {:else}
        <ul class="partchips">
          {#each parts.filter((p) => p.side === side) as part (part.id)}
            <li>
              <span>{part.name}</span>
              <button type="button" aria-label="Remove {part.name}" onclick={() => remove(part.id)}>×</button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>

  {#each fields as part (part.id)}
    <label class="field">
      {part.name}
      <textarea bind:value={values[part.id]}></textarea>
    </label>
  {/each}
  {#each parts.filter((p) => p.kind === 'picture') as part (part.id)}
    <label class="filebtn">
      <input class="sr" type="file" accept="image/png,image/jpeg,image/gif,image/webp" onchange={(e) => keepFile(part.id, 'img', e)} />
      {#if picUrl(part.id)}<img alt="" src={picUrl(part.id)} />{/if}
      <span>{fileLabel(part.id) || part.name}</span>
    </label>
  {/each}
  {#each parts.filter((p) => p.kind === 'sound') as part (part.id)}
    <button type="button" class="filebtn" onclick={() => (soundFor = part.id)}>
      <span>{fileLabel(part.id) || part.name}</span>
    </button>
  {/each}

  {#if !locked}
    <button type="button" class="textbtn" onclick={() => (adding = true)}>Add a part</button>
  {/if}

  <button type="button" class="switch" class:on={both} role="switch" aria-checked={both} onclick={() => (both = !both)}>
    <span>Both ways</span>
    <i></i>
  </button>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="savebar">
    <button type="submit" class="btn" disabled={!filled}>Save</button>
    <button type="button" class="btn quiet" onclick={oncancel}>Cancel</button>
  </div>
</form>

<Sheet open={adding} onclose={() => (adding = false)} label="Add a part">
  <form onsubmit={addPart}>
    <div class="row">
      {#each [['text', 'Text'], ['picture', 'Picture'], ['sound', 'Sound'], ['line', 'Line']] as item (item[0])}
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

<Sheet open={!!soundFor} onclose={() => (soundFor = '')} label="Sound">
  <SoundSheet onuse={useSound} />
</Sheet>
