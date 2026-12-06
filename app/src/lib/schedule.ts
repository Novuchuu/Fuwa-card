import { addDays, dateOf, dayOf, daysBetween } from '@fuwa/core/dates';
import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card as Memory } from 'ts-fsrs';
import type { Card, CardsData, Grade, Review, Side } from './cards';
import { hasBlank } from './media';

/** FSRS defaults, with the fixed 90% target. Fuzz stays off so two devices replay the same log to the same due time. */
const engine = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: false }));

const NEW_A_DAY = 10;
const SOON = 20 * 60 * 1000;

export interface FaceRef {
  card: string;
  side: Side;
}

export interface Today {
  /** Due right now, reviews before new cards. */
  now: FaceRef[];
  /** Learning cards due within 20 minutes. Shown after `now` when the sitting still has other cards. */
  soon: FaceRef[];
  review: number;
  fresh: number;
  /** Faces due later today, including `soon`. */
  later: number;
}

export interface DeckRecap {
  name: string;
  learned: number;
  good: number;
  again: number;
}

export interface Recap {
  cards: number;
  minutes: number;
  tomorrow: number;
  later: number;
  decks: DeckRecap[];
}

const key = (f: FaceRef) => `${f.card}:${f.side}`;

const isNew = (m: Memory) => m.state === State.New;

function memory(reviews: Review[], now: number): Memory {
  const sorted = reviews.slice().sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let card = createEmptyCard(new Date(sorted[0]?.at ?? now));
  for (const r of sorted) {
    card = engine.next(card, new Date(r.at), r.rating === 'again' ? Rating.Again : Rating.Good).card;
  }
  return card;
}

interface Info {
  ref: FaceRef;
  mem: Memory;
  reviews: Review[];
  index: number;
  hidden: boolean;
}

function build(data: CardsData, now: number): Info[] {
  const grouped = new Map<string, Review[]>();
  for (const r of data.reviews) {
    const k = `${r.card}:${r.side}`;
    const list = grouped.get(k);
    if (list) list.push(r);
    else grouped.set(k, [r]);
  }
  const day = dayOf(now);
  const end = dateOf(addDays(day, 1)).getTime();
  const infos: Info[] = [];
  data.cards.forEach((card, index) => {
    const sides: Side[] = hasBlank(card, data.parts) ? ['f'] : card.both ? ['f', 'b'] : ['f'];
    for (const side of sides) {
      const reviews = (grouped.get(`${card.id}:${side}`) ?? []).slice().sort((a, b) => a.at - b.at);
      infos.push({ ref: { card: card.id, side }, mem: memory(reviews, now), reviews, index, hidden: false });
    }
  });
  for (const card of data.cards) {
    if (!card.both) continue;
    const front = infos.find((i) => i.ref.card === card.id && i.ref.side === 'f');
    const back = infos.find((i) => i.ref.card === card.id && i.ref.side === 'b');
    if (!front || !back) continue;
    const frontToday = front.reviews.some((r) => dayOf(r.at) === day);
    const backToday = back.reviews.some((r) => dayOf(r.at) === day);
    if (frontToday && !backToday) back.hidden = true;
    else if (backToday && !frontToday) front.hidden = true;
    else if (!frontToday && !backToday) {
      const up = (i: Info) => isNew(i.mem) || i.mem.due.getTime() < end;
      if (up(front) && up(back)) {
        const pick = prefer(front, back);
        if (pick !== front) front.hidden = true;
        if (pick !== back) back.hidden = true;
      }
    }
  }
  return infos;
}

function prefer(front: Info, back: Info): Info {
  const frontNew = isNew(front.mem);
  const backNew = isNew(back.mem);
  if (frontNew !== backNew) return frontNew ? back : front;
  if (!frontNew && !backNew && front.mem.due.getTime() !== back.mem.due.getTime()) {
    return front.mem.due.getTime() < back.mem.due.getTime() ? front : back;
  }
  return front;
}

export function today(data: CardsData, now: number): Today {
  const infos = build(data, now);
  const day = dayOf(now);
  const start = dateOf(day).getTime();
  const end = dateOf(addDays(day, 1)).getTime();
  const visible = infos.filter((i) => !i.hidden);
  const backlog = visible.some((i) => !isNew(i.mem) && i.mem.due.getTime() < start);
  const used = infos.filter((i) => i.reviews.length > 0 && dayOf(i.reviews[0].at) === day).length;
  const due = visible.filter((i) => !isNew(i.mem) && i.mem.due.getTime() <= now);
  const learning = due
    .filter((i) => i.mem.state === State.Learning || i.mem.state === State.Relearning)
    .sort((a, b) => a.mem.due.getTime() - b.mem.due.getTime() || a.index - b.index);
  const reviewing = due
    .filter((i) => i.mem.state === State.Review)
    .sort((a, b) => a.mem.due.getTime() - b.mem.due.getTime() || a.index - b.index);
  const slots = backlog ? 0 : Math.max(0, NEW_A_DAY - used);
  const fresh = visible
    .filter((i) => isNew(i.mem))
    .sort((a, b) => a.index - b.index || (a.ref.side === 'f' ? -1 : 1))
    .slice(0, slots);
  const soon = visible
    .filter((i) => !isNew(i.mem) && i.mem.due.getTime() > now && i.mem.due.getTime() <= now + SOON)
    .sort((a, b) => a.mem.due.getTime() - b.mem.due.getTime());
  const later = visible.filter((i) => !isNew(i.mem) && i.mem.due.getTime() > now && i.mem.due.getTime() < end).length;
  return {
    now: [...learning, ...reviewing, ...fresh].map((i) => i.ref),
    soon: soon.map((i) => i.ref),
    review: learning.length + reviewing.length,
    fresh: fresh.length,
    later
  };
}

/**
 * What to show this sitting. Cards due within 20 minutes follow the ones due now,
 * so Again comes back after the other cards. `just` is the face answered this moment:
 * it does not repeat immediately when nothing else is due.
 */
export function lineup(data: CardsData, now: number, just?: FaceRef): FaceRef[] {
  const day = today(data, now);
  const seen = new Set(day.now.map(key));
  const tail = day.soon.filter((f) => !seen.has(key(f)));
  if (day.now.length > 0) return [...day.now, ...tail];
  return tail.filter((f) => !just || key(f) !== key(just));
}

export function dueOf(data: CardsData, face: FaceRef): number | null {
  const card = data.cards.find((c) => c.id === face.card);
  if (!card || (face.side === 'b' && !card.both)) return null;
  const reviews = data.reviews.filter((r) => r.card === face.card && r.side === face.side);
  if (reviews.length === 0) return null;
  return memory(reviews, reviews[0].at).due.getTime();
}

export function dueIf(data: CardsData, face: FaceRef, rating: Grade, now: number): number {
  const reviews = data.reviews.filter((r) => r.card === face.card && r.side === face.side);
  const extra: Review = { id: `preview-${rating}`, card: face.card, side: face.side, rating, at: now, mod: now };
  return memory([...reviews, extra], now).due.getTime();
}

export function gradeWord(data: CardsData, face: FaceRef, rating: Grade, now: number): string {
  const due = dueIf(data, face, rating, now);
  const extra: Review = { id: `preview-${rating}`, card: face.card, side: face.side, rating, at: now, mod: now };
  const line = lineup({ ...data, reviews: [...data.reviews, extra] }, now + 1, face);
  if (line.some((f) => key(f) === key(face))) return 'in a few cards';
  return whenLabel(due, now);
}

/** How far away a due time is, in the same words the grade buttons use. */
export function whenLabel(due: number, now: number): string {
  const days = daysBetween(dayOf(now), dayOf(due));
  if (days <= 0) {
    const min = Math.max(1, Math.round((due - now) / 60_000));
    if (min < 60) return min === 1 ? 'in 1 min' : `in ${min} min`;
    const hr = Math.round(min / 60);
    return hr === 1 ? 'in 1 hour' : `in ${hr} hours`;
  }
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}

export function prompt(card: Card, side: Side): string {
  return side === 'b' ? card.back : card.front;
}

export function answerText(card: Card, side: Side): string {
  return side === 'b' ? card.front : card.back;
}

export function recap(data: CardsData, started: number, finished: number): Recap {
  const touched = new Map<string, { deck: string; wasNew: boolean; rating: Grade }>();
  const session = data.reviews
    .filter((r) => r.at >= started && r.at <= finished)
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  for (const r of session) {
    const card = data.cards.find((c) => c.id === r.card);
    if (!card) continue;
    const have = touched.get(r.card);
    if (have) have.rating = r.rating;
    else {
      const prior = data.reviews.some((p) => p.card === r.card && p.side === r.side && p.at < started);
      touched.set(r.card, { deck: card.deck, wasNew: !prior, rating: r.rating });
    }
  }
  const byDeck = new Map<string, DeckRecap>();
  for (const row of touched.values()) {
    const name = data.decks.find((d) => d.id === row.deck)?.name ?? 'Deck';
    let g = byDeck.get(row.deck);
    if (!g) {
      g = { name, learned: 0, good: 0, again: 0 };
      byDeck.set(row.deck, g);
    }
    if (row.rating === 'again') g.again += 1;
    else if (row.wasNew) g.learned += 1;
    else g.good += 1;
  }
  const decks = [...byDeck.values()].sort(
    (a, b) => b.learned + b.good + b.again - (a.learned + a.good + a.again) || a.name.localeCompare(b.name)
  );
  const endTomorrow = dateOf(addDays(dayOf(finished), 2)).getTime() - 1;
  return {
    cards: touched.size,
    minutes: touched.size === 0 ? 0 : Math.max(1, Math.round((finished - started) / 60_000)),
    tomorrow: today(data, endTomorrow).now.length,
    later: today(data, finished).later,
    decks
  };
}
