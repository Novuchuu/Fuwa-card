const MAX_BYTES = 90;

const STEM_CLEAN = /[^\p{L}\p{N} ._\-()]/gu;

function utf8ByteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

function stripEdgeDots(stem: string): string {
  return stem.replace(/^\.+/, '').replace(/\.+$/, '');
}

function sanitizeStem(raw: string, fallback: string): string {
  let stem = raw.trim().normalize('NFC');
  stem = stem.replace(STEM_CLEAN, '').replace(/\s+/g, ' ').trim();
  stem = stripEdgeDots(stem.replace(/\.{2,}/g, '.'));
  return stem || fallback;
}

function truncateStem(stem: string, suffix: string, fallback: string): string {
  if (utf8ByteLength(stem + suffix) <= MAX_BYTES) return stem;
  const chars = [...stem];
  while (chars.length && utf8ByteLength(chars.join('') + suffix) > MAX_BYTES) {
    chars.pop();
  }
  let out = stripEdgeDots(chars.join('').trimEnd().replace(/\.{2,}/g, '.'));
  return out || fallback;
}

export function deckExportTxtName(deckName: string, kind: 'cards' | 'import'): string {
  const suffix = kind === 'import' ? '-import.txt' : '.txt';
  const fallback = kind === 'import' ? 'deck' : 'cards';
  const stem = truncateStem(sanitizeStem(deckName, fallback), suffix, fallback);
  return stem + suffix;
}

export { MAX_BYTES as exportTxtNameMaxBytes };