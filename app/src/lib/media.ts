import type { Card, Part } from './cards';
import { partsForCard } from './layout';

/** A picture or sound kept in the save and synced with the cards. `data` is base64. */
export const MEDIA_MAX = 4_000_000;

const SOUND = ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/ogg', 'audio/opus', 'audio/flac', 'audio/webm'];
const IMAGE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export function allowedMime(kind: 'picture' | 'sound', mime: string): boolean {
  const base = mime.split(';')[0].trim().toLowerCase();
  return (kind === 'picture' ? IMAGE : SOUND).includes(base);
}

export function hasBlank(card: Card, parts: Part[]): boolean {
  const texts = partsForCard(card, parts).filter((p) => p.kind === 'text' || p.kind === 'cloze');
  const values = texts.length ? texts.map((p) => card.values[p.id] || '') : [card.front, card.back];
  return values.some((v) => /\[\[[^\]]+\]\]/.test(v));
}

export interface Bit {
  text?: string;
  blank?: string;
}

/** Split `[[word]]` out of a line. The word is what the person types. */
export function splitBlanks(text: string): Bit[] {
  const out: Bit[] = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let i = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > i) out.push({ text: text.slice(i, at) });
    out.push({ blank: m[1] });
    i = at + m[0].length;
  }
  if (i < text.length) out.push({ text: text.slice(i) });
  return out.length ? out : [{ text }];
}

export function dataUrl(mime: string, data: string): string {
  return `data:${mime};base64,${data}`;
}
