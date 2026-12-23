import { describe, expect, it } from 'vitest';
import { deckExportTxtName, exportTxtNameMaxBytes } from './exportName';

describe('deckExportTxtName', () => {
  it('keeps a non-ASCII deck title in the file name', () => {
    expect(deckExportTxtName('日本語デッキ', 'import')).toBe('日本語デッキ-import.txt');
    expect(deckExportTxtName('あいう', 'cards')).toBe('あいう.txt');
  });

  it('fits a long deck title within the desktop safe_name byte limit', () => {
    const long = 'a'.repeat(80);
    const name = deckExportTxtName(long, 'import');
    expect(name.endsWith('-import.txt')).toBe(true);
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(exportTxtNameMaxBytes);
    expect(name.length).toBeGreaterThan('-import.txt'.length);
  });

  it('falls back when the title has no allowed characters', () => {
    expect(deckExportTxtName('@@@', 'import')).toBe('deck-import.txt');
  });

  it('turns ellipses into a safe desktop file name', () => {
    const name = deckExportTxtName('Wait...what', 'cards');
    expect(name).toBe('Wait.what.txt');
    expect(name).not.toContain('..');
  });

  it('keeps precomposed accents after NFC', () => {
    const decomposed = 'cafe\u0301';
    expect(deckExportTxtName(decomposed, 'import')).toBe('café-import.txt');
  });
});