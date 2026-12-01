import { describe, expect, it } from 'vitest';
import { mergeCards, parseCards, type Card, type CardsData, type Deck } from './cards';

const deck = (id: string, name: string): Deck => ({ id, name, mod: 1 });
const card = (id: string, deckId: string, front: string): Card => ({ id, deck: deckId, front, back: 'answer', mod: 1 });

const data = (decks: Deck[], cards: Card[]): CardsData => ({ format: 1, decks, cards });

describe('saved cards', () => {
  it('reads a deck and a text card back', () => {
    const saved = data([deck('d1', 'Hiragana')], [card('c1', 'd1', 'あ')]);
    expect(parseCards(JSON.stringify(saved))).toEqual(saved);
  });

  it('refuses a different format', () => {
    const raw = JSON.stringify({ format: 2, decks: [deck('d1', 'Hiragana')], cards: [] });
    expect(() => parseCards(raw)).toThrow(/format 2/);
  });

  it('keeps a card added on each device', () => {
    const base = data([deck('d1', 'Hiragana')], []);
    const mine = data([deck('d1', 'Hiragana')], [card('c1', 'd1', 'あ')]);
    const theirs = data([deck('d1', 'Hiragana')], [card('c2', 'd1', 'い')]);
    const out = mergeCards(base, mine, theirs);
    expect(out.cards.map((c) => c.front).sort()).toEqual(['あ', 'い']);
    expect(out.decks.map((d) => d.name)).toEqual(['Hiragana']);
  });
});
