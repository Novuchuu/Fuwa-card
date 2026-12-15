import { alive } from '@fuwa/core/merge';
import { describe, expect, it } from 'vitest';
import { FORMAT, type CardsData } from './cards';
import { buriedRow } from './stamp';
import { addDeck, addFolder, copyTo, decksUnder, moveTo, removeCards, removeItems, rename, restoreCards } from './tree';

const blank = (): CardsData => ({ format: FORMAT, folders: [], templates: [], parts: [], decks: [], cards: [], reviews: [], media: [] });

function ids() {
  let n = 0;
  return () => `id${++n}`;
}

describe('folder tree', () => {
  it('nests folders and keeps a deck inside the deepest one', () => {
    let data = addFolder(blank(), '', 'School', 'school', 1);
    data = addFolder(data, 'school', 'Biology', 'bio', 2);
    data = addFolder(data, 'bio', 'Cells', 'cells', 3);
    data = addDeck(data, 'cells', 'Organelles', 'deck', 4);
    data = {
      ...data,
      cards: [{ id: 'card', deck: 'deck', template: '', values: {}, front: 'mitochondria', back: 'energy', both: false, mod: 5 }]
    };
    expect(decksUnder(data, 'school')).toEqual(['deck']);
    expect(decksUnder(data, '')).toEqual(['deck']);
    expect(decksUnder(data, 'cells')).toEqual(['deck']);
  });

  it('refuses to move a folder into itself or into a folder inside it', () => {
    let data = addFolder(blank(), '', 'School', 'school', 1);
    data = addFolder(data, 'school', 'Biology', 'bio', 2);
    expect(() => moveTo(data, ['school'], [], 'school', 3)).toThrow(/inside itself/);
    expect(() => moveTo(data, ['school'], [], 'bio', 3)).toThrow(/inside itself/);
  });

  it('moves a deck between folders and leaves a deck inside a moved folder where it is', () => {
    let data = addFolder(blank(), '', 'School', 'school', 1);
    data = addFolder(data, '', 'Music', 'music', 2);
    data = addDeck(data, 'school', 'Kanji', 'kanji', 3);
    data = addDeck(data, 'school', 'Songs', 'songs', 4);
    const moved = moveTo(data, ['school'], ['songs'], 'music', 9);
    expect(moved.folders.find((f) => f.id === 'school')?.parent).toBe('music');
    expect(moved.decks.find((d) => d.id === 'kanji')?.folder).toBe('school');
    expect(moved.decks.find((d) => d.id === 'songs')?.folder).toBe('school');
    const deckOnly = moveTo(data, [], ['songs'], 'music', 9);
    expect(deckOnly.decks.find((d) => d.id === 'songs')?.folder).toBe('music');
    expect(deckOnly.decks.find((d) => d.id === 'kanji')?.folder).toBe('school');
  });

  it('copies a folder with its decks and cards, and not the reviews', () => {
    let data = addFolder(blank(), '', 'School', 'school', 1);
    data = addFolder(data, 'school', 'Biology', 'bio', 2);
    data = addDeck(data, 'bio', 'Cells', 'deck', 3);
    data = {
      ...data,
      cards: [{ id: 'card', deck: 'deck', template: '', values: {}, front: 'cell', back: 'unit', both: true, mod: 4 }],
      reviews: [{ id: 'rev', card: 'card', side: 'f', rating: 'good', at: 4, mod: 4 }]
    };
    const copy = copyTo(data, ['school'], [], '', ids(), 8);
    const schools = copy.folders.filter((f) => f.name === 'School');
    expect(schools).toHaveLength(2);
    const born = schools.find((f) => f.id !== 'school')!;
    const bio = copy.folders.find((f) => f.name === 'Biology' && f.id !== 'bio')!;
    expect(bio.parent).toBe(born.id);
    const deck = copy.decks.find((d) => d.id !== 'deck')!;
    expect(deck.folder).toBe(bio.id);
    const card = copy.cards.find((c) => c.id !== 'card')!;
    expect(card.deck).toBe(deck.id);
    expect(card.front).toBe('cell');
    expect(copy.reviews).toEqual(data.reviews);
    expect(copy.reviews.some((r) => r.card === card.id)).toBe(false);
  });

  it('deletes a folder, the decks inside it, and their cards and reviews', () => {
    let data = addFolder(blank(), '', 'School', 'school', 1);
    data = addDeck(data, 'school', 'Kanji', 'deck', 2);
    data = addDeck(data, '', 'Loose', 'loose', 3);
    data = {
      ...data,
      cards: [
        { id: 'c1', deck: 'deck', template: '', values: {}, front: '日', back: 'sun', both: false, mod: 4 },
        { id: 'c2', deck: 'loose', template: '', values: {}, front: 'cat', back: 'neko', both: false, mod: 5 }
      ],
      reviews: [{ id: 'r1', card: 'c1', side: 'f', rating: 'again', at: 6, mod: 6 }]
    };
    const left = removeItems(data, ['school'], []);
    expect(alive(left.folders)).toEqual([]);
    expect(buriedRow(left.folders.find((f) => f.id === 'school')!)).toBe(true);
    expect(alive(left.decks).map((d) => d.id)).toEqual(['loose']);
    expect(buriedRow(left.decks.find((d) => d.id === 'deck')!)).toBe(true);
    expect(alive(left.cards).map((c) => c.id)).toEqual(['c2']);
    expect(buriedRow(left.cards.find((c) => c.id === 'c1')!)).toBe(true);
    expect(alive(left.reviews)).toEqual([]);
    expect(buriedRow(left.reviews.find((r) => r.id === 'r1')!)).toBe(true);
  });

  it('renames a folder without moving it', () => {
    const data = addFolder(blank(), '', 'School', 'school', 1);
    const next = rename(data, 'school', 'Campus', 9);
    expect(next.folders[0]).toMatchObject({ name: 'Campus', parent: '', mod: 9 });
  });

  it('restores a soft-deleted card', () => {
    let data = addDeck(blank(), '', 'Kanji', 'deck', 1);
    data = {
      ...data,
      cards: [{ id: 'c1', deck: 'deck', template: data.decks[0].template, values: {}, front: 'a', back: 'b', both: false, mod: 2 }]
    };
    data = removeCards(data, ['c1']);
    expect(alive(data.cards)).toHaveLength(0);
    data = restoreCards(data, ['c1'], 8);
    const row = data.cards.find((c) => c.id === 'c1');
    expect(buriedRow(row!)).toBe(false);
    expect(alive(data.cards).find((c) => c.id === 'c1')?.front).toBe('a');
  });
});
