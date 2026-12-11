import { describe, expect, it } from 'vitest';
import { parseCards } from './cards';
import { hasBlank, splitBlanks } from './media';

describe('blanks and media', () => {
  it('splits a blank out of a line', () => {
    expect(splitBlanks('a [[cat]] sits')).toEqual([{ text: 'a ' }, { blank: 'cat' }, { text: ' sits' }]);
  });

  it('reads a picture from a format 4 save and drops a bad file', () => {
    const raw = JSON.stringify({
      format: 4,
      decks: [{ id: 'd1', name: 'A', mod: 1 }],
      cards: [{ id: 'c1', deck: 'd1', front: 'cat', back: 'neko', mod: 1 }],
      media: [
        { id: 'img:ok', mime: 'image/png', name: 'cat.png', data: 'aaa', mod: 1 },
        { id: 'nope', mime: 'image/png', name: 'x', data: 'aaa', mod: 1 }
      ]
    });
    const out = parseCards(raw);
    expect(out.format).toBe(7);
    expect(out.media.map((m) => m.id)).toEqual(['img:ok']);
    expect(hasBlank({ ...out.cards[0], front: '[[a]]' }, [])).toBe(true);
  });
});
