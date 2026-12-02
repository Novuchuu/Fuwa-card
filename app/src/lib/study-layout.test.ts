import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const study = readFileSync(join(here, 'Study.svelte'), 'utf8');
const appCss = readFileSync(join(here, '../app.css'), 'utf8')
  .split('\n')
  .filter((line) => !line.startsWith('@import'))
  .join('\n');

/** The two card faces, in source order: the question, then the answer. */
function faceClasses(source: string): [string, string] {
  const buttons = [...source.matchAll(/<button[^>]*class="([^"]*\bface\b[^"]*)"/g)].map((m) => m[1]);
  if (buttons.length !== 2) throw new Error(`expected two card faces, found ${buttons.length}`);
  return [buttons[0], buttons[1]];
}

function styleBlock(source: string): string {
  const m = source.match(/<style>([\s\S]*?)<\/style>/);
  if (!m) throw new Error('Study.svelte has no style block');
  return m[1];
}

describe('review card', () => {
  it('gives both faces the card, not the 44px back button', () => {
    const [prompt, answer] = faceClasses(study);
    const style = document.createElement('style');
    style.textContent = `${appCss}\n${styleBlock(study)}`;
    document.head.append(style);
    const host = document.createElement('div');
    host.innerHTML = `<div class="flip" style="position:relative;width:384px;height:816px">
      <button class="${prompt}"></button>
      <button class="${answer}"></button>
    </div>`;
    document.body.append(host);
    const buttons = [...host.querySelectorAll('button')];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      const box = getComputedStyle(button);
      expect(box.width).not.toBe('44px');
      expect(box.height).not.toBe('44px');
    }
    host.remove();
    style.remove();
  });
});
