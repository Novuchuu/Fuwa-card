import { describe, expect, it } from 'vitest';
import { readBackup } from './backup';
import { FORMAT } from './cards';

describe('backup restore', () => {
  it('accepts a saved library JSON', () => {
    const raw = JSON.stringify({
      format: FORMAT,
      folders: [],
      templates: [],
      parts: [],
      decks: [{ id: 'd1', name: 'Animals', folder: '', template: 't1', mod: 1 }],
      cards: [],
      reviews: [],
      media: []
    });
    const found = readBackup(raw);
    expect(found?.decks).toBe(1);
    expect(found?.cards).toBe(0);
  });

  it('rejects other apps', () => {
    expect(readBackup(JSON.stringify({ app: 'fuwa-note', lines: [] }))).toBeNull();
  });
});