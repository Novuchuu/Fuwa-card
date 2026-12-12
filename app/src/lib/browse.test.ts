process.env.TZ = 'America/New_York';

import { describe, expect, it } from 'vitest';
import { FORMAT, type Card, type CardsData, type Review } from './cards';
import { deckView, exportText, parts } from './browse';

const now = new Date(2026, 11, 2, 15, 0, 0).getTime();
const card = (id: string, front: string, back: string, mod: number): Card => ({
  id,
  deck: 'd',
  template: '',
  values: {},
  front,
  back,
  both: false,
  mod
});
const review = (id: string, cardId: string, at: number): Review => ({
  id,
  card: cardId,
  side: 'f',
  rating: 'good',
  at,
  mod: at
});

function saved(cards: Card[], reviews: Review[] = []): CardsData {
  return { format: FORMAT, folders: [], templates: [], parts: [], media: [], decks: [{ id: 'd', name: 'Cells', folder: '', template: '', mod: 1 }], cards, reviews };
}

describe('deck page', () => {
  it('shows every card newest first, tagged, when no chip is on', () => {
    const cards = Array.from({ length: 11 }, (_, i) => card('n' + i, 'card ' + i, 'back', i === 10 ? 50 : i + 1));
    const view = deckView(saved(cards), 'd', now, null, '');
    expect(view.rows.map((r) => r.card.id)[0]).toBe('n10');
    expect(view.rows.find((r) => r.card.id === 'n10')?.tag).toBe('unlearned');
    expect(view.rows.find((r) => r.card.id === 'n0')?.tag).toBe('new');
    expect(view.counts.new).toBe(10);
    expect(view.counts.unlearned).toBe(11);
    expect(view.counts.due).toBe(0);
    expect(view.rows).toHaveLength(11);
  });

  it('filters with one chip and matches either side', () => {
    const first = new Date(2026, 10, 1, 9, 0, 0).getTime();
    const data = saved(
      [card('a', 'Mitochondria', 'Makes energy', 2), card('b', 'Where is the energy stored', 'In bonds', 1)],
      [review('r1', 'a', first), review('r2', 'a', first + 10 * 60_000)]
    );
    const due = deckView(data, 'd', now, 'due', 'energy');
    expect(due.rows.map((r) => r.card.id)).toEqual(['a']);
    expect(due.rows[0].back.some((p) => p.mark && p.text.toLowerCase() === 'energy')).toBe(true);
    expect(due.rows[0].front.some((p) => p.mark)).toBe(false);
    const both = deckView(data, 'd', now, null, 'energy');
    expect(both.rows.map((r) => r.card.id).sort()).toEqual(['a', 'b']);
    expect(parts('Makes energy', 'energy').filter((p) => p.mark).map((p) => p.text)).toEqual(['energy']);
  });

  it('writes the selected cards as plain text', () => {
    const data = saved([card('a', 'cat', 'a small animal', 1)]);
    expect(exportText(data.cards)).toBe('Q: cat\nA: a small animal');
  });
});
