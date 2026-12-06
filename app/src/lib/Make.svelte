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

  function move(id: string, x: number, y: number) {
    parts = parts.map((p) => (p.id === id ? { ...p, x, y } : p));
  }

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
  <button type="button" class="back" onclick={oncancel}>‹</button>
  <h2 class="grow">{deck?.name}</h2>
</div>

<form aria-label="New card" onsubmit={save}>
  <div class="preview">
    <button type="button" class="lock" aria-label={locked ? 'Unlock' : 'Lock'} onclick={() => (locked = !locked)}>
      {locked ? '🔒' : '🔓'}
    </button>
    <button type="button" class="flip" onclick={() => (side = side === 'f' ? 'b' : 'f')}>{side === 'f' ? 'Front' : 'Back'}</button>
    <div class="stagebox">
      <CardFace {card} {side} {parts} media={files} editing={!locked} onmove={move} onremove={remove} />
    </div>
  </div>

  {#each fields as part (part.id)}
    <label>
      {part.name}
      <textarea bind:value={values[part.id]}></textarea>
    </label>
  {/each}
  {#each parts.filter((p) => p.kind === 'picture') as part (part.id)}
    <label>
      {part.name}
      <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onchange={(e) => keepFile(part.id, 'img', e)} />
    </label>
  {/each}
  {#each parts.filter((p) => p.kind === 'sound') as part (part.id)}
    <button type="button" class="btn quiet" onclick={() => (soundFor = part.id)}>{part.name}</button>
  {/each}

  {#if !locked}
    <button type="button" class="btn quiet" onclick={() => (adding = true)}>Add a part</button>
  {/if}

  <label class="ways">
    <input type="checkbox" bind:checked={both} />
    Both ways
  </label>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  <div class="row">
    <button type="submit" class="btn" disabled={!filled}>Save card</button>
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
