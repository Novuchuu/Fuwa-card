import type { Card, CardsData } from './cards';
import { serializeCards } from './textImport';
import { dueOf, today } from './schedule';
import { dayOf, daysBetween } from '@fuwa/core/dates';

export type Chip = 'new' | 'due' | 'learned' | 'unlearned';
export type Tag = 'new' | 'due' | 'unlearned' | 'later';

export interface Part {
  text: string;
  mark: boolean;
}

export interface DeckRow {
  card: Card;
  tag: Tag;
  later: string;
  front: Part[];
  back: Part[];
  hit: boolean;
}

export interface DeckView {
  rows: DeckRow[];
  total: number;
  counts: Record<Chip, number>;
}

export function parts(text: string, query: string): Part[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [{ text, mark: false }];
  const lower = text.toLowerCase();
  const out: Part[] = [];
  let i = 0;
  while (i < text.length) {
    const at = lower.indexOf(needle, i);
    if (at < 0) {
      out.push({ text: text.slice(i), mark: false });
      break;
    }
    if (at > i) out.push({ text: text.slice(i, at), mark: false });
    out.push({ text: text.slice(at, at + needle.length), mark: true });
    i = at + needle.length;
  }
  return out.filter((p) => p.text);
}

function marked(list: Part[]): boolean {
  return list.some((p) => p.mark);
}

/** One row per card. No chip shows every card, newest first, each with a tag. */
export function deckView(data: CardsData, deckId: string, now: number, chip: Chip | null, query: string): DeckView {
  const day = today(data, now);
  const fresh = new Set<string>();
  const due = new Set<string>();
  for (const face of day.now) {
    const card = data.cards.find((c) => c.id === face.card);
    if (!card || card.deck !== deckId) continue;
    const started = data.reviews.some((r) => r.card === face.card && r.side === face.side);
    if (started) due.add(face.card);
    else fresh.add(face.card);
  }
  const cards = data.cards.filter((c) => c.deck === deckId);
  const inDeck = new Set(cards.map((c) => c.id));
  const learned = new Set(data.reviews.filter((r) => inDeck.has(r.card)).map((r) => r.card));
  const counts: Record<Chip, number> = {
    new: cards.filter((c) => fresh.has(c.id)).length,
    due: cards.filter((c) => due.has(c.id)).length,
    learned: cards.filter((c) => learned.has(c.id)).length,
    unlearned: cards.filter((c) => !learned.has(c.id)).length
  };
  let rows: DeckRow[] = cards.map((card) => {
    const front = parts(card.front, query);
    const back = parts(card.back, query);
    const started = learned.has(card.id);
    let tag: Tag = 'later';
    if (due.has(card.id)) tag = 'due';
    else if (fresh.has(card.id)) tag = 'new';
    else if (!started) tag = 'unlearned';
    const next = nextDue(data, card);
    return {
      card,
      tag,
      later: next != null ? dueTag(next, now) : '',
      front,
      back,
      hit: !query.trim() || marked(front) || marked(back)
    };
  });
  if (chip === 'new') rows = rows.filter((r) => fresh.has(r.card.id));
  else if (chip === 'due') rows = rows.filter((r) => due.has(r.card.id));
  else if (chip === 'learned') rows = rows.filter((r) => learned.has(r.card.id));
  else if (chip === 'unlearned') rows = rows.filter((r) => !learned.has(r.card.id));
  rows = rows.filter((r) => r.hit);
  rows.sort((a, b) => b.card.mod - a.card.mod || (a.card.id < b.card.id ? 1 : -1));
  return { rows, total: cards.length, counts };
}

function nextDue(data: CardsData, card: Card): number | null {
  const sides = card.both ? (['f', 'b'] as const) : (['f'] as const);
  let best: number | null = null;
  for (const side of sides) {
    const due = dueOf(data, { card: card.id, side });
    if (due == null) continue;
    if (best == null || due < best) best = due;
  }
  return best;
}

/** Status on a deck row: Due now, Today, Tomorrow, or a short date. */
export function dueTag(due: number, now: number): string {
  const days = daysBetween(dayOf(now), dayOf(due));
  if (days < 0 || due <= now) return 'Due now';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return new Date(due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function exportText(cards: Card[], parts: CardsData['parts'] = []): string {
  if (!cards.length) return '';
  return serializeCards(cards, parts);
}
