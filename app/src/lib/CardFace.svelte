<script lang="ts">
  import type { Card, MediaFile, Part, Side } from './cards';
  import { dataUrl, splitBlanks } from './media';

  let {
    card,
    side,
    parts,
    media = [],
    editing = false,
    study = false,
    reveal = true,
    play = false,
    onmove,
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
    onmove?: (id: string, x: number, y: number) => void;
    onremove?: (id: string) => void;
  } = $props();

  const shown = $derived(parts.filter((p) => p.template === card.template && p.side === side));
  const texts = $derived(shown.filter((p) => p.kind === 'text'));
  const lineOf = (part?: Part) => (part ? card.values[part.id] || '' : side === 'b' ? card.back : card.front);
  const plainText = $derived(lineOf(texts[0]));
  const blanked = $derived(study && /\[\[[^\]]+\]\]/.test(plainText));
  const plain = $derived(!editing && !blanked && shown.every((p) => p.kind === 'text') && texts.length <= 1);
  const fileOf = (id: string) => media.find((m) => m.id === id);

  function drag(part: Part, e: PointerEvent) {
    if (!editing || !onmove) return;
    const canvas = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = part.x;
    const oy = part.y;
    const move = (ev: PointerEvent) => {
      const x = Math.min(100 - part.w, Math.max(0, ox + ((ev.clientX - sx) / canvas.width) * 100));
      const y = Math.min(100 - part.h, Math.max(0, oy + ((ev.clientY - sy) / canvas.height) * 100));
      onmove(part.id, Math.round(x), Math.round(y));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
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
  <span class="canvas">
    {#each shown as part (part.id)}
      {@const value = (card.values[part.id] || '').trim()}
      {@const file = fileOf(value)}
      {#if part.kind === 'line' || editing || (part.kind === 'text' && value) || (file && (part.kind === 'picture' || part.kind === 'sound'))}
        <div
          class="bit"
          class:line={part.kind === 'line'}
          class:ghost={editing && !value && part.kind !== 'line'}
          class:drag={editing}
          role={editing ? 'button' : 'presentation'}
          style:left="{part.x}%"
          style:top="{part.y}%"
          style:width="{part.w}%"
          style:height="{part.kind === 'line' ? '0' : part.h + '%'}"
          onpointerdown={(e) => editing && drag(part, e)}
        >
          {#if part.kind === 'text'}
            {@render words(value || (editing ? part.name : ''))}
          {:else if part.kind === 'picture' && file}
            <img alt="" src={dataUrl(file.mime, file.data)} />
          {:else if part.kind === 'sound' && file}
            <audio src={dataUrl(file.mime, file.data)} autoplay={play} controls></audio>
          {:else if editing}
            {part.name}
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
    text-align: center;
    overflow: hidden;
    font-family: var(--display);
    font-size: clamp(1rem, 4vw, 1.8rem);
    color: var(--ink);
    overflow-wrap: anywhere;
  }
  .bit.line { border-top: 2px solid var(--rule-strong); }
  .bit.ghost { border: 1px dashed var(--rule-strong); color: var(--soft); font-family: var(--body); font-size: 13px; }
  .bit.drag { touch-action: none; cursor: grab; }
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
</style>
