import { merge3 } from '@fuwa/core/merge';

export const FORMAT = 1;

export interface Deck {
  id: string;
  name: string;
  mod: number;
}

export interface Card {
  id: string;
  deck: string;
  front: string;
  back: string;
  mod: number;
}

export interface CardsData {
  format: typeof FORMAT;
  decks: Deck[];
  cards: Card[];
}

export function emptyCards(): CardsData {
  return { format: FORMAT, decks: [], cards: [] };
}

export function newId(): string {
  return crypto.randomUUID();
}

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const when = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function oneDeck(v: unknown): Deck | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const name = text(o.name, 80);
  if (!name) return null;
  return { id: o.id, name, mod: when(o.mod) };
}

function oneCard(v: unknown): Card | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id || typeof o.deck !== 'string' || !o.deck) return null;
  const front = text(o.front, 4000);
  const back = text(o.back, 4000);
  if (!front || !back) return null;
  return { id: o.id, deck: o.deck, front, back, mod: when(o.mod) };
}

export function parseCards(textIn: string): CardsData {
  let raw: unknown;
  try {
    raw = JSON.parse(textIn);
  } catch {
    throw new Error("That isn't Fuwa Cards data.");
  }
  const o = record(raw);
  if (!o) throw new Error("That isn't Fuwa Cards data.");
  if (o.format !== FORMAT) {
    const got = typeof o.format === 'number' ? String(o.format) : 'unknown';
    throw new Error(`This copy of Fuwa Cards uses format ${FORMAT}. That data is format ${got}.`);
  }
  const decks = (Array.isArray(o.decks) ? o.decks : []).map(oneDeck).filter((d): d is Deck => !!d);
  const ids = new Set(decks.map((d) => d.id));
  const cards = (Array.isArray(o.cards) ? o.cards : [])
    .map(oneCard)
    .filter((c): c is Card => !!c && ids.has(c.deck));
  return { format: FORMAT, decks, cards };
}

export function mergeCards(base: CardsData | null, mine: CardsData, theirs: CardsData): CardsData {
  const out = merge3(base, mine, theirs, { lists: ['decks', 'cards'] });
  const ids = new Set(out.decks.map((d) => d.id));
  return { format: FORMAT, decks: out.decks, cards: out.cards.filter((c) => ids.has(c.deck)) };
}
