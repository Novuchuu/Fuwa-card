import type { Action } from 'svelte/action';

let swallow = false;

/** The click that ends a hold should not also open the tile. */
export function consumeHoldClick(): boolean {
  if (!swallow) return false;
  swallow = false;
  return true;
}

interface HoldOpts {
  armed: boolean;
  onhold: () => void;
}

/** Press and hold, or right-click, to start selecting. A short tap stays a normal click. */
export const hold: Action<HTMLElement, HoldOpts> = (node, initial) => {
  let opts = initial;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let x = 0;
  let y = 0;

  function clear() {
    if (timer) clearTimeout(timer);
    timer = undefined;
  }

  function down(e: PointerEvent) {
    if (!opts.armed || e.button !== 0) return;
    x = e.clientX;
    y = e.clientY;
    clear();
    timer = setTimeout(() => {
      timer = undefined;
      swallow = true;
      opts.onhold();
    }, 450);
  }

  function move(e: PointerEvent) {
    if (!timer) return;
    if (Math.hypot(e.clientX - x, e.clientY - y) > 12) clear();
  }

  function up() {
    clear();
  }

  function menu(e: MouseEvent) {
    if (!opts.armed) return;
    e.preventDefault();
    swallow = true;
    opts.onhold();
  }

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  node.addEventListener('contextmenu', menu);
  return {
    update(next) {
      opts = next;
    },
    destroy() {
      clear();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('contextmenu', menu);
    }
  };
};
