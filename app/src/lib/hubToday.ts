import { addDays, dayOf } from '@fuwa/core/dates';
import type { TodayFile } from '@fuwa/core/hub';
import { hubReadToday } from '@fuwa/core/native';
import type { CardsData } from './cards';
import { buriedRow } from './stamp';
import { today as studyToday } from './schedule';

export type DeckDue = { id: string; name: string; due: number; new: number };

export type CardsTodayFile = TodayFile & {
  day: string;
  due: number;
  review: number;
  fresh: number;
  decks: DeckDue[];
  streak?: number;
  retention?: number;
};

const REQUEST_RETENTION = 0.9;

function dueInDeck(data: CardsData, deckId: string, faces: ReturnType<typeof studyToday>['now']): { due: number; fresh: number } {
  let due = 0;
  let fresh = 0;
  const seen = new Set<string>();
  for (const face of faces) {
    const card = data.cards.find((c) => c.id === face.card);
    if (!card || card.deck !== deckId || buriedRow(card)) continue;
    if (seen.has(face.card)) continue;
    seen.add(face.card);
    const started = data.reviews.some((r) => r.card === face.card && r.side === face.side);
    if (started) due += 1;
    else fresh += 1;
  }
  return { due, fresh };
}

function studyStreak(data: CardsData, now: number): number {
  let streak = 0;
  let day = dayOf(now);
  for (;;) {
    const studied = data.reviews.some((r) => !buriedRow(r) && dayOf(r.at) === day);
    if (!studied) break;
    streak += 1;
    const prev = addDays(day, -1);
    if (prev === day) break;
    day = prev;
  }
  return streak;
}

export function buildCardsToday(data: CardsData, now: number, prev: TodayFile | null): CardsTodayFile {
  const day = studyToday(data, now);
  const dueCards = new Set(day.now.map((f) => f.card));
  const decks = data.decks
    .filter((d) => !buriedRow(d))
    .map((d) => {
      const counts = dueInDeck(data, d.id, day.now);
      return { id: d.id, name: d.name, due: counts.due, new: counts.fresh };
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const streak = studyStreak(data, now);
  return {
    app: 'cards',
    day: dayOf(now),
    due: dueCards.size,
    review: day.review,
    fresh: day.fresh,
    decks: decks.map(({ id, name, due, new: n }) => ({ id, name, due, new: n })),
    ...(streak > 0 ? { streak } : {}),
    retention: REQUEST_RETENTION,
    updatedAt: Date.now(),
    applied: prev?.applied ?? [],
  };
}

export async function mergePrevCardsToday(now: number): Promise<TodayFile | null> {
  const raw = await hubReadToday('cards');
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as CardsTodayFile;
    if (o && o.day === dayOf(now)) return o;
  } catch {
    /* */
  }
  return null;
}