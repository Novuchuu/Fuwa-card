import { describe, expect, it } from 'vitest';
import { mergeCards, parseCards, type Card, type CardsData, type Deck, type Review } from './cards';

const deck = (id: string, name: string): Deck => ({ id, name, mod: 1 });
const card = (id: string, deckId: string, front: string, both = false): Card => ({
  id,
  deck: deckId,
  front,
  back: 'answer',
  both,
  mod: 1
});

const data = (decks: Deck[], cards: Card[], reviews: Review[] = []): CardsData => ({
  format: 2,
  decks,
  cards,
  reviews
});

describe('saved cards', () => {
  it('reads a deck and a text card back', () => {
    const saved = data([deck('d1', 'Hiragana')], [card('c1', 'd1', 'あ')]);
    expect(parseCards(JSON.stringify(saved))).toEqual(saved);
  });

  it('reads a format 1 save as one-way cards with no reviews', () => {
    const raw = JSON.stringify({
      format: 1,
      decks: [deck('d1', 'Hiragana')],
      cards: [{ id: 'c1', deck: 'd1', front: 'あ', back: 'a', mod: 1 }]
    });
    expect(parseCards(raw)).toEqual({
      format: 2,
      decks: [deck('d1', 'Hiragana')],
      cards: [{ id: 'c1', deck: 'd1', front: 'あ', back: 'a', both: false, mod: 1 }],
      reviews: []
    });
  });

  it('refuses a newer format', () => {
    const raw = JSON.stringify({ format: 3, decks: [deck('d1', 'Hiragana')], cards: [], reviews: [] });
    expect(() => parseCards(raw)).toThrow(/format 3/);
  });

  it('drops a review that is not Again or Good', () => {
    const raw = {
      format: 2,
      decks: [deck('d1', 'Hiragana')],
      cards: [card('c1', 'd1', 'あ')],
      reviews: [
        { id: 'ok', card: 'c1', side: 'f', rating: 'good', at: 10, mod: 10 },
        { id: 'no', card: 'c1', side: 'f', rating: 'easy', at: 11, mod: 11 },
        { id: 'gone', card: 'missing', side: 'f', rating: 'again', at: 12, mod: 12 }
      ]
    };
    expect(parseCards(JSON.stringify(raw)).reviews.map((r) => r.id)).toEqual(['ok']);
  });

  it('keeps a card added on each device', () => {
    const base = data([deck('d1', 'Hiragana')], []);
    const mine = data([deck('d1', 'Hiragana')], [card('c1', 'd1', 'あ')]);
    const theirs = data([deck('d1', 'Hiragana')], [card('c2', 'd1', 'い')]);
    const out = mergeCards(base, mine, theirs);
    expect(out.cards.map((c) => c.front).sort()).toEqual(['あ', 'い']);
    expect(out.decks.map((d) => d.name)).toEqual(['Hiragana']);
    expect(out.format).toBe(2);
  });

  it('keeps a card edit from one device and a review from the other', () => {
    const base = data([deck('d1', 'Hiragana')], [card('c1', 'd1', 'あ')]);
    const edited = card('c1', 'd1', '猫');
    edited.mod = 50;
    const mine = data([deck('d1', 'Hiragana')], [edited]);
    const theirs = data(
      [deck('d1', 'Hiragana')],
      [card('c1', 'd1', 'あ')],
      [{ id: 'r1', card: 'c1', side: 'f', rating: 'good', at: 40, mod: 40 }]
    );
    const out = mergeCards(base, mine, theirs);
    expect(out.cards[0].front).toBe('猫');
    expect(out.reviews.map((r) => r.id)).toEqual(['r1']);
  });
});
