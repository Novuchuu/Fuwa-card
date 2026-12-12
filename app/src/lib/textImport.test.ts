import { describe, expect, it } from 'vitest';
import type { Card } from './cards';
import { aiImportPrompt, materializeImport, normalizeClozeText, normalizeFront, parseImportText, serializeCard } from './textImport';

const card = (front: string): Card => ({
  id: '1',
  deck: 'd',
  template: '',
  values: {},
  front,
  back: '',
  both: false,
  mod: 1
});

describe('parseImportText', () => {
  it('reads a simple Q/A block', () => {
    const r = parseImportText('Q: cat\nA: a small animal');
    expect(r.cards).toEqual([{ front: 'cat', back: 'a small animal', extras: [], both: undefined, hint: undefined }]);
    expect(r.issues).toHaveLength(0);
  });

  it('accepts Front/Back and multi-line answers', () => {
    const r = parseImportText('Front: Japan\nBack: An island nation\nin East Asia.');
    expect(r.cards[0].front).toBe('Japan');
    expect(r.cards[0].back).toBe('An island nation\nin East Asia.');
  });

  it('splits on --- and blank lines before the next Q', () => {
    const text = 'Q: one\nA: 1\n\nQ: two\nA: 2\n\n---\n\nQ: three\nA: 3';
    const r = parseImportText(text);
    expect(r.cards.map((c) => c.front)).toEqual(['one', 'two', 'three']);
  });

  it('handles hint, extras, both, and cloze', () => {
    const text = `Q: {{c1::Tokyo}}
A: capital
Hint: Japan
Reading: とうきょう
Both: yes`;
    const r = parseImportText(text);
    expect(r.cards[0]).toMatchObject({
      front: '{{c1::Tokyo}}',
      back: 'capital',
      hint: 'Japan',
      both: true
    });
    expect(r.cards[0].extras[0]).toEqual({ name: 'Reading', value: 'とうきょう' });
  });

  it('strips an outer code fence and normalizes Windows newlines', () => {
    const text = '```\r\nQ: hi\r\nA: there\r\n```';
    const r = parseImportText(text);
    expect(r.cards).toHaveLength(1);
    expect(r.cards[0].front).toBe('hi');
  });

  it('ignores deck metadata and reports bad blocks', () => {
    const r = parseImportText('# deck: Test\n\nQ: ok\nA: fine\n\n---\n\nnot a card');
    expect(r.cards).toHaveLength(1);
    expect(r.issues.length).toBeGreaterThan(0);
  });

  it('tolerates bullets and numbering on labels', () => {
    const r = parseImportText('* Q: a\n1. A: b');
    expect(r.cards[0].front).toBe('a');
    expect(r.cards[0].back).toBe('b');
  });
});

describe('normalizeFront', () => {
  it('collapses space for duplicate checks', () => {
    expect(normalizeFront('  Cat  \n')).toBe('cat');
    expect(normalizeFront('Cat')).toBe('cat');
  });
});

describe('serializeCard', () => {
  it('round-trips simple cards', () => {
    const block = serializeCard({ ...card('x'), back: 'y' });
    const r = parseImportText(block);
    expect(r.cards[0].front).toBe('x');
    expect(r.cards[0].back).toBe('y');
  });
});

describe('normalizeClozeText', () => {
  it('maps Anki cloze to bracket blanks', () => {
    expect(normalizeClozeText('{{c1::Tokyo}}')).toBe('[[Tokyo]]');
  });
});

describe('materializeImport', () => {
  it('stores cloze as bracket blanks', () => {
    const { parts, values } = materializeImport('id', { front: '{{c1::cat}}', back: '', extras: [] }, 1);
    const front = parts.find((p) => p.name === 'Front');
    expect(values[front!.id]).toBe('[[cat]]');
    expect(front!.kind).toBe('cloze');
  });
});

describe('aiImportPrompt', () => {
  it('includes deck name, count, and placeholder', () => {
    const p = aiImportPrompt({ deckName: 'N5', count: 10 });
    expect(p).toContain('N5');
    expect(p).toContain('10 cards');
    expect(p).toContain('<paste your notes here>');
  });
});