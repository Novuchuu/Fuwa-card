import { describe, expect, it } from 'vitest';
import { mergeCards, parseCards, type Card, type CardsData, type Deck, type Part, type Review } from './cards';
import { retarget } from './template';

const deck = (id: string, name: string, folder = ''): Deck => ({ id, name, folder, template: '', mod: 1 });
const card = (id: string, deckId: string, front: string, both = false): Card => ({
  id,
  deck: deckId,
  template: '',
  values: {},
  front,
  back: 'answer',
  both,
  mod: 1
});

const data = (decks: Deck[], cards: Card[] = [], reviews: Review[] = [], folders: CardsData['folders'] = []): CardsData => ({
  format: 5,
  folders,
  templates: [],
  parts: [],
  decks,
  cards,
  reviews,
  media: []
});

describe('saved cards', () => {
  it('reads a deck and a text card back', () => {
    const saved = data([deck('d1', 'Hiragana', '')], [card('c1', 'd1', 'あ')]);
    saved.decks[0].template = 'd1:basic';
    saved.templates = [{ id: 'd1:basic', name: 'Basic', mod: 1 }];
    saved.parts = [
      { id: 'd1:basic:f', template: 'd1:basic', name: 'Front', kind: 'text', side: 'f', x: 8, y: 30, w: 84, h: 40, mod: 1 },
      { id: 'd1:basic:b', template: 'd1:basic', name: 'Back', kind: 'text', side: 'b', x: 8, y: 30, w: 84, h: 40, mod: 1 }
    ];
    saved.cards[0].template = 'd1:basic';
    saved.cards[0].values = { 'd1:basic:f': 'あ', 'd1:basic:b': 'answer' };
    expect(parseCards(JSON.stringify(saved))).toEqual(saved);
  });

  it('reads a format 1 save as one-way cards with no reviews', () => {
    const raw = JSON.stringify({
      format: 1,
      decks: [deck('d1', 'Hiragana')],
      cards: [{ id: 'c1', deck: 'd1', front: 'あ', back: 'a', mod: 1 }]
    });
    const out = parseCards(raw);
    expect(out.format).toBe(5);
    expect(out.cards[0]).toMatchObject({ front: 'あ', back: 'a', both: false, template: 'd1:basic' });
    expect(out.cards[0].values['d1:basic:f']).toBe('あ');
    expect(out.templates.map((t) => t.name)).toEqual(['Basic']);
  });

  it('reads a format 2 save at Home', () => {
    const raw = JSON.stringify({
      format: 2,
      decks: [{ id: 'd1', name: 'Hiragana', mod: 1 }],
      cards: [card('c1', 'd1', 'あ')],
      reviews: []
    });
    expect(parseCards(raw).decks[0].folder).toBe('');
    expect(parseCards(raw).format).toBe(5);
  });

  it('refuses a newer format', () => {
    const raw = JSON.stringify({ format: 6, decks: [deck('d1', 'Hiragana')], cards: [], reviews: [] });
    expect(() => parseCards(raw)).toThrow(/format 6/);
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
    expect(out.format).toBe(5);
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

  it('lets the newer move win when both devices move a deck', () => {
    const folder = (id: string, name: string) => ({ id, name, parent: '', mod: 1 });
    const base = data([deck('d1', 'Kanji')], [], [], [folder('a', 'School'), folder('b', 'Home work')]);
    const mine = data([deck('d1', 'Kanji', 'a')], [], [], base.folders);
    mine.decks[0].mod = 10;
    const theirs = data([deck('d1', 'Kanji', 'b')], [], [], base.folders);
    theirs.decks[0].mod = 20;
    expect(mergeCards(base, mine, theirs).decks[0].folder).toBe('b');
    expect(mergeCards(base, theirs, mine).decks[0].folder).toBe('b');
  });

  it('lets the newer rename win', () => {
    const base = data([deck('d1', 'Kanji')]);
    const mine = data([{ ...deck('d1', 'Grammar'), mod: 4 }]);
    const theirs = data([{ ...deck('d1', 'Kana'), mod: 9 }]);
    expect(mergeCards(base, mine, theirs).decks[0].name).toBe('Kana');
  });

  it('keeps a deck and its cards when the other device deletes the folder', () => {
    const folder = { id: 'f', name: 'School', parent: '', mod: 1 };
    const base = data([deck('d1', 'Kanji', 'f')], [card('c1', 'd1', '日')], [], [folder]);
    const mine = data([], [], [], []);
    const moved = deck('d1', 'Kanji', '');
    moved.mod = 30;
    const theirs = data([moved], [card('c1', 'd1', '日')], [], [folder]);
    const out = mergeCards(base, mine, theirs);
    expect(out.folders.map((f) => f.id)).toEqual([]);
    expect(out.decks.map((d) => d.id)).toEqual(['d1']);
    expect(out.decks[0].folder).toBe('');
    expect(out.cards.map((c) => c.front)).toEqual(['日']);
  });

  it('keeps a card edit when the other device deletes the deck', () => {
    const base = data([deck('d1', 'Kanji')], [card('c1', 'd1', '日')]);
    const mine = data([], []);
    const edited = card('c1', 'd1', '本');
    edited.mod = 12;
    const theirs = data([deck('d1', 'Kanji')], [edited]);
    const out = mergeCards(base, mine, theirs);
    expect(out.decks.map((d) => d.id)).toEqual(['d1']);
    expect(out.cards.map((c) => c.front)).toEqual(['本']);
  });

  it('drops a card one device deleted when the deck stays', () => {
    const base = data([deck('d1', 'Kanji')], [card('c1', 'd1', '日'), card('c2', 'd1', '本')]);
    const mine = data([deck('d1', 'Kanji')], [card('c2', 'd1', '本')]);
    const theirs = data([deck('d1', 'Kanji')], [card('c1', 'd1', '日'), card('c2', 'd1', '本')]);
    expect(mergeCards(base, mine, theirs).cards.map((c) => c.id)).toEqual(['c2']);
  });

  it('breaks a cycle by undoing the older move', () => {
    const base = data([], [], [], [
      { id: 'f', name: 'School', parent: '', mod: 1 },
      { id: 'g', name: 'Biology', parent: '', mod: 1 }
    ]);
    const mine = data([], [], [], [
      { id: 'f', name: 'School', parent: 'g', mod: 10 },
      { id: 'g', name: 'Biology', parent: '', mod: 1 }
    ]);
    const theirs = data([], [], [], [
      { id: 'f', name: 'School', parent: '', mod: 1 },
      { id: 'g', name: 'Biology', parent: 'f', mod: 20 }
    ]);
    const out = mergeCards(base, mine, theirs);
    expect(out.folders.find((f) => f.id === 'f')?.parent).toBe('');
    expect(out.folders.find((f) => f.id === 'g')?.parent).toBe('f');
  });

  it('keeps a folder when a deck inside it was renamed on the other device', () => {
    const folder = { id: 'f', name: 'School', parent: '', mod: 1 };
    const base = data([deck('d1', 'Kanji', 'f')], [], [], [folder]);
    const renamed = { ...deck('d1', 'Kana', 'f'), mod: 8 };
    const out = mergeCards(base, data([], []), data([renamed], [], [], [folder]));
    expect(out.folders.map((f) => f.id)).toEqual(['f']);
    expect(out.decks[0]).toMatchObject({ name: 'Kana', folder: 'f' });
  });

  it('sends a folder home when its parent was deleted and nothing inside changed', () => {
    const base = data([], [], [], [
      { id: 'p', name: 'School', parent: '', mod: 1 },
      { id: 'c', name: 'Biology', parent: 'p', mod: 1 }
    ]);
    const mine = data([], [], [], [{ id: 'c', name: 'Biology', parent: 'p', mod: 1 }]);
    const theirs = base;
    const out = mergeCards(base, mine, theirs);
    expect(out.folders.map((f) => f.id)).toEqual(['c']);
    expect(out.folders[0].parent).toBe('');
  });

  it('keeps a part added on each device', () => {
    const part = (id: string, name: string): Part => ({
      id,
      template: 't',
      name,
      kind: 'text',
      side: 'f',
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      mod: 1
    });
    const base = data([deck('d1', 'Hiragana')]);
    base.templates = [{ id: 't', name: 'Basic', mod: 1 }];
    const mine = { ...base, parts: [part('a', 'Word')] };
    const theirs = { ...base, parts: [part('b', 'Meaning')] };
    expect(mergeCards(base, mine, theirs).parts.map((p) => p.name).sort()).toEqual(['Meaning', 'Word']);
  });

  it('keeps text when a card changes to a template with the same part name', () => {
    const parts: Part[] = [
      { id: 'a', template: 't1', name: 'Front', kind: 'text', side: 'f', x: 0, y: 0, w: 1, h: 1, mod: 1 },
      { id: 'b', template: 't2', name: 'Front', kind: 'text', side: 'f', x: 0, y: 0, w: 1, h: 1, mod: 1 }
    ];
    const source = card('c', 'd1', 'hello');
    source.template = 't1';
    source.values = { a: 'hello' };
    expect(retarget(source, parts, 't2', 2).values.b).toBe('hello');
  });
});
