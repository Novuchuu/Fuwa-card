import { describe, expect, it } from 'vitest';
import { FORMAT, mergeCards, parseCards, type Card, type CardsData, type Deck, type Part, type Template } from './cards';
import { applyTemplatePick, clonePartsForCard, draftFromDeckTemplate, hasOwnLayout, partsForCard, snapPct, templateParts } from './layout';
import { basicTemplate } from './template';
import { stamp } from './template';

const part = (patch: Partial<Part> & Pick<Part, 'id'>): Part => ({
  template: '',
  card: '',
  name: 'Part',
  kind: 'text',
  side: 'f',
  x: 10,
  y: 20,
  w: 50,
  h: 30,
  z: 0,
  align: 'center',
  scale: 1,
  mod: 1,
  ...patch
});

const card = (id: string, template = ''): Card => ({
  id,
  deck: 'd1',
  template,
  values: {},
  front: '',
  back: '',
  both: false,
  mod: 1
});

describe('layout data', () => {
  it('snaps near guides', () => {
    expect(snapPct(49)).toBe(50);
    expect(snapPct(41)).toBe(41);
  });

  it('prefers card-owned parts over template parts', () => {
    const c = card('c1', 'tpl');
    const parts: Part[] = [
      part({ id: 'a', template: 'tpl', card: '', side: 'f', name: 'Template' }),
      part({ id: 'b', card: 'c1', side: 'f', name: 'Mine', x: 5 })
    ];
    expect(partsForCard(c, parts).map((p) => p.id)).toEqual(['b']);
    expect(hasOwnLayout('c1', parts)).toBe(true);
  });

  it('seeds a new card from the deck basic template', () => {
    const deckId = 'd1';
    const made = basicTemplate(deckId, 1);
    const out = draftFromDeckTemplate('draft', made.template.id, [made.template], made.parts, 2);
    expect(out).not.toBeNull();
    expect(out!.parts.map((p) => p.name)).toEqual(['Front', 'Back']);
    expect(out!.parts.every((p) => p.card === 'draft')).toBe(true);
  });

  it('copies a template onto a blank card draft', () => {
    const tpl: Template = { id: 'tpl', name: 'Vocab', both: true, mod: 1 };
    const parts: Part[] = [
      part({ id: 'f', template: 'tpl', name: 'Word', side: 'f' }),
      part({ id: 'b', template: 'tpl', name: 'Meaning', side: 'b', kind: 'hint' })
    ];
    const out = applyTemplatePick('draft', tpl, parts, 2);
    expect(out.both).toBe(true);
    expect(out.parts.every((p) => p.card === 'draft')).toBe(true);
    expect(out.values[out.parts[0].id]).toBe('');
  });

  it('stamps search text from owned layout parts', () => {
    const c = card('c1');
    const owned = clonePartsForCard(
      [part({ id: 'old', template: 't', name: 'Front', side: 'f' }), part({ id: 'oldb', template: 't', name: 'Back', side: 'b' })],
      'c1',
      3
    );
    const values = { [owned[0].id]: 'hello', [owned[1].id]: 'world' };
    const next = stamp({ ...c, values }, owned);
    expect(next.front).toBe('hello');
    expect(next.back).toBe('world');
  });
});

describe('sync merge', () => {
  it('keeps card-owned layout from each device', () => {
    const deck: Deck = { id: 'd1', name: 'Deck', folder: '', template: 'd1:basic', mod: 1 };
    const base: CardsData = {
      format: FORMAT,
      folders: [],
      templates: [],
      parts: [],
      decks: [deck],
      cards: [],
      reviews: [],
      media: []
    };
    const owned = part({ id: 'p1', card: 'c1', name: 'Front', side: 'f', x: 22 });
    const mine = {
      ...base,
      cards: [{ ...card('c1'), mod: 2, values: { p1: 'a' } }],
      parts: [owned]
    };
    const theirs = {
      ...base,
      cards: [{ ...card('c2'), mod: 2, values: { p2: 'b' } }],
      parts: [part({ id: 'p2', card: 'c2', name: 'Front', side: 'f', x: 33 })]
    };
    const out = mergeCards(base, mine, theirs);
    expect(out.cards.map((c) => c.id).sort()).toEqual(['c1', 'c2']);
    expect(partsForCard(out.cards.find((c) => c.id === 'c1')!, out.parts)[0].x).toBe(22);
    expect(partsForCard(out.cards.find((c) => c.id === 'c2')!, out.parts)[0].x).toBe(33);
  });
});

describe('format 7 round-trip', () => {
  it('keeps templates, owned parts and media through parse', () => {
    const raw: CardsData = {
      format: FORMAT,
      folders: [],
      templates: [{ id: 'tpl', name: 'Photo', both: false, mod: 1 }],
      parts: [
        part({ id: 'p1', template: 'tpl', name: 'Pic', kind: 'picture', side: 'f' }),
        part({ id: 'p2', card: 'c1', name: 'Pic', kind: 'picture', side: 'f', x: 12, y: 15, w: 70, h: 40, z: 2 })
      ],
      decks: [{ id: 'd1', name: 'Deck', folder: '', template: 'd1:basic', mod: 1 }],
      cards: [
        {
          id: 'c1',
          deck: 'd1',
          template: 'tpl',
          values: { p2: 'img:1' },
          front: '',
          back: '',
          both: false,
          mod: 2
        }
      ],
      reviews: [],
      media: [{ id: 'img:1', mime: 'image/png', name: 'face.png', data: 'aGk=', mod: 1 }]
    };
    const out = parseCards(JSON.stringify(raw));
    expect(out.format).toBe(FORMAT);
    expect(out.templates[0].name).toBe('Photo');
    expect(templateParts('tpl', out.parts)).toHaveLength(1);
    expect(partsForCard(out.cards[0], out.parts)[0].x).toBe(12);
    expect(out.media[0].name).toBe('face.png');
  });
});