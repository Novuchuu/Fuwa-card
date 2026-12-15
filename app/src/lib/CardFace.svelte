<script lang="ts">
  import type { Card, MediaFile, Part, Side } from './cards';
  import { splitBlanks } from './media';
  import { ensureMediaUrl, mediaSrc } from './mine.svelte';
  import { partsForCard, snapPct } from './layout';

  let {
    card,
    side,
    parts,
    media = [],
    editing = false,
    study = false,
    reveal = true,
    play = false,
    picked = '',
    onpick,
    onmove,
    onresize,
    onremove
  }: {
    card: Card;
    side: Side;
    parts: Part[];
    media?: MediaFile[];
    editing?: boolean;
    study?: boolean;
    reveal?: boolean;
    play?: boolean;
    picked?: string;
    onpick?: (id: string) => void;
    onmove?: (id: string, x: number, y: number) => void;
    onresize?: (id: string, w: number, h: number) => void;
    onremove?: (id: string) => void;
  } = $props();

  const shown = $derived(partsForCard(card, parts).filter((p) => p.side === side));
  const texts = $derived(shown.filter((p) => p.kind === 'text' || p.kind === 'cloze' || p.kind === 'hint'));
  const lineOf = (part?: Part) => (part ? card.values[part.id] || '' : side === 'b' ? card.back : card.front);
  const plainText = $derived(lineOf(texts[0]));
  const blanked = $derived(study && /\[\[[^\]]+\]\]/.test(plainText));
  const plain = $derived(
    !editing &&
      !blanked &&
      shown.every((p) => p.kind === 'text' || p.kind === 'hint') &&
      texts.length <= 1 &&
      texts[0]?.kind === 'text'
  );
  const fileOf = (id: string) => media.find((m) => m.id === id);

  $effect(() => {
    for (const part of shown) {
      if (part.kind !== 'picture' && part.kind !== 'sound') continue;
      const id = card.values[part.id];
      const file = id ? fileOf(id) : undefined;
      if (file) ensureMediaUrl(file);
    }
  });

  function guides(except: string): number[] {
    const out = [0, 25, 50, 75, 100];
    for (const part of shown) {
      if (part.id === except) continue;
      out.push(part.x, part.y, part.x + part.w, part.y + part.h);
    }
    return out;
  }

  function drag(part: Part, e: PointerEvent) {
    if (!editing || !onmove) return;
    onpick?.(part.id);
    const canvas = (e.currentTarget as HTMLElement).closest('.layout-canvas')!.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = part.x;
    const oy = part.y;
    const move = (ev: PointerEvent) => {
      const rawX = ox + ((ev.clientX - sx) / canvas.width) * 100;
      const rawY = oy + ((ev.clientY - sy) / canvas.height) * 100;
      const x = snapPct(Math.min(100 - part.w, Math.max(0, rawX)), guides(part.id));
      const y = snapPct(Math.min(100 - part.h, Math.max(0, rawY)), guides(part.id));
      onmove(part.id, x, y);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function resize(part: Part, e: PointerEvent) {
    if (!editing || !onresize) return;
    e.stopPropagation();
    const canvas = (e.currentTarget as HTMLElement).closest('.layout-canvas')!.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const ow = part.w;
    const oh = part.h;
    const move = (ev: PointerEvent) => {
      const w = snapPct(Math.min(100 - part.x, Math.max(8, ow + ((ev.clientX - sx) / canvas.width) * 100)), guides(part.id));
      const h = snapPct(Math.min(100 - part.y, Math.max(6, oh + ((ev.clientY - sy) / canvas.height) * 100)), guides(part.id));
      onresize(part.id, w, h);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function clozeStudy(part: Part): boolean {
    return study && (part.kind === 'cloze' || (part.kind === 'text' && /\[\[[^\]]+\]\]/.test(card.values[part.id] || '')));
  }
</script>

{#snippet words(text: string)}
  {#each splitBlanks(text) as bit, i (i)}
    {#if bit.blank}
      {#if reveal}<span class="hit">{bit.blank}</span>{:else}<input class="gap" aria-label="Missing word" />{/if}
    {:else}{bit.text}{/if}
  {/each}
{/snippet}

{#if plain}
  <span class="words">{plainText}</span>
{:else}
  <span class="canvas layout-canvas">
    {#each shown as part (part.id)}
      {@const value = (card.values[part.id] || '').trim()}
      {@const file = fileOf(value)}
      {#if part.kind === 'line' || editing || (value && (part.kind === 'text' || part.kind === 'cloze' || part.kind === 'hint')) || (file && (part.kind === 'picture' || part.kind === 'sound'))}
        <div
          class="bit"
          class:line={part.kind === 'line'}
          class:hint={part.kind === 'hint'}
          class:ghost={editing && !value && part.kind !== 'line'}
          class:drag={editing}
          class:picked={editing && picked === part.id}
          role={editing ? 'button' : 'presentation'}
          style:left="{part.x}%"
          style:top="{part.y}%"
          style:width="{part.w}%"
          style:height="{part.kind === 'line' ? '0' : part.h + '%'}"
          style:z-index={10 + part.z}
          style:text-align={part.align}
          style:justify-content={part.align === 'left' ? 'flex-start' : part.align === 'right' ? 'flex-end' : 'center'}
          style:font-size="calc(clamp(0.85rem, 3.2vw, 1.45rem) * {part.scale})"
          onpointerdown={(e) => editing && drag(part, e)}
        >
          {#if part.kind === 'text' || part.kind === 'cloze'}
            {#if clozeStudy(part)}
              {@render words(value)}
            {:else}
              {@render words(value || (editing ? part.name : ''))}
            {/if}
          {:else if part.kind === 'hint'}
            <span class="hinttxt">{value || (editing ? part.name : '')}</span>
          {:else if part.kind === 'picture' && file}
            <img alt="" src={mediaSrc(file)} />
          {:else if part.kind === 'sound' && file}
            <audio src={mediaSrc(file)} autoplay={play} controls></audio>
          {:else if editing}
            {part.name}
          {/if}
          {#if editing && onresize}
            <span class="resize" role="presentation" onpointerdown={(e) => resize(part, e)}></span>
          {/if}
          {#if editing && onremove}
            <button type="button" class="x" aria-label="Remove {part.name}" onclick={(e) => { e.stopPropagation(); onremove?.(part.id); }}>×</button>
          {/if}
        </div>
      {/if}
    {/each}
  </span>
{/if}

<style>
  .words {
    font-family: var(--display);
    font-weight: 500;
    font-size: clamp(2rem, 10vw, 4.5rem);
    line-height: 1.15;
    text-align: center;
    overflow-wrap: anywhere;
    color: var(--ink);
  }
  .canvas { position: absolute; inset: 0; }
  .bit {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    font-family: var(--display);
    color: var(--ink);
    overflow-wrap: anywhere;
    box-sizing: border-box;
  }
  .bit.line { border-top: 2px solid var(--rule-strong); align-items: flex-start; }
  .bit.hint .hinttxt { color: var(--soft); font-family: var(--body); font-size: 0.92em; }
  .bit.ghost { border: 1px dashed var(--rule-strong); color: var(--soft); font-family: var(--body); font-size: 13px; }
  .bit.drag { touch-action: none; cursor: grab; }
  .bit.picked { outline: 2px solid var(--accent); outline-offset: 1px; }
  .gap {
    width: 7rem;
    margin: 0 4px;
    border: 0;
    border-bottom: 2px solid var(--ink);
    background: transparent;
    text-align: center;
    font: inherit;
  }
  .hit { border-bottom: 2px solid var(--accent); }
  img { max-width: 100%; max-height: 100%; object-fit: contain; }
  audio { width: 100%; }
  .x {
    position: absolute;
    top: 0;
    right: 0;
    border: 0;
    background: transparent;
    color: var(--danger);
    width: 28px;
    height: 28px;
  }
  .resize {
    position: absolute;
    right: 2px;
    bottom: 2px;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    border: 2px solid var(--accent);
    background: var(--card-solid);
    cursor: nwse-resize;
    touch-action: none;
  }
</style>