import { merge3 } from '@fuwa/core/merge';

export const FORMAT = 2;

export type Side = 'f' | 'b';
export type Grade = 'again' | 'good';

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
  both: boolean;
  mod: number;
}

export interface Review {
  id: string;
  card: string;
  side: Side;
  rating: Grade;
  at: number;
  mod: number;
}

export interface CardsData {
  format: typeof FORMAT;
  decks: Deck[];
  cards: Card[];
  reviews: Review[];
}

export function emptyCards(): CardsData {
  return { format: FORMAT, decks: [], cards: [], reviews: [] };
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
  return { id: o.id, deck: o.deck, front, back, both: o.both === true, mod: when(o.mod) };
}

function oneReview(v: unknown): Review | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id || typeof o.card !== 'string' || !o.card) return null;
  if (o.side !== 'f' && o.side !== 'b') return null;
  if (o.rating !== 'again' && o.rating !== 'good') return null;
  const at = when(o.at);
  if (!at) return null;
  return { id: o.id, card: o.card, side: o.side, rating: o.rating, at, mod: when(o.mod) || at };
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
  // Format 1 is decks and text cards. It loads as format 2 with one-way cards and no reviews.
  if (o.format !== 1 && o.format !== FORMAT) {
    const got = typeof o.format === 'number' ? String(o.format) : 'unknown';
    throw new Error(`This copy of Fuwa Cards uses format ${FORMAT}. That data is format ${got}.`);
  }
  const decks = (Array.isArray(o.decks) ? o.decks : []).map(oneDeck).filter((d): d is Deck => !!d);
  const ids = new Set(decks.map((d) => d.id));
  const cards = (Array.isArray(o.cards) ? o.cards : [])
    .map(oneCard)
    .filter((c): c is Card => !!c && ids.has(c.deck));
  const cardIds = new Set(cards.map((c) => c.id));
  const reviews = (Array.isArray(o.reviews) ? o.reviews : [])
    .map(oneReview)
    .filter((r): r is Review => !!r && cardIds.has(r.card));
  return { format: FORMAT, decks, cards, reviews };
}

export function mergeCards(base: CardsData | null, mine: CardsData, theirs: CardsData): CardsData {
  const out = merge3(base, mine, theirs, { lists: ['decks', 'cards', 'reviews'] });
  const ids = new Set(out.decks.map((d) => d.id));
  const cards = out.cards.filter((c) => ids.has(c.deck));
  const cardIds = new Set(cards.map((c) => c.id));
  return {
    format: FORMAT,
    decks: out.decks,
    cards,
    reviews: out.reviews.filter((r) => cardIds.has(r.card))
  };
}
