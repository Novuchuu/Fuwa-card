<script lang="ts">
  import type { Card, Part, Side } from './cards';

  let {
    card,
    side,
    parts,
    editing = false,
    onmove,
    onremove
  }: {
    card: Card;
    side: Side;
    parts: Part[];
    editing?: boolean;
    onmove?: (id: string, x: number, y: number) => void;
    onremove?: (id: string) => void;
  } = $props();

  const shown = $derived(parts.filter((p) => p.template === card.template && p.side === side));
  const texts = $derived(shown.filter((p) => p.kind === 'text'));
  const plain = $derived(!editing && shown.every((p) => p.kind === 'text') && texts.length <= 1);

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

{#if plain}
  <span class="words">{texts[0] ? card.values[texts[0].id] || (side === 'b' ? card.back : card.front) : side === 'b' ? card.back : card.front}</span>
{:else}
  <span class="canvas">
    {#each shown as part (part.id)}
      {@const value = (card.values[part.id] || '').trim()}
      {#if part.kind === 'line' || editing || (part.kind === 'text' && value)}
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
            {value || (editing ? part.name : '')}
          {:else if editing}
            {part.name}
          {/if}
          {#if editing && onremove}
            <button type="button" class="x" aria-label="Remove {part.name}" onclick={(e) => { e.stopPropagation(); onremove(part.id); }}>×</button>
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
