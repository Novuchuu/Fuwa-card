process.env.TZ = 'America/New_York';

import { dateOf, dayOf } from '@fuwa/core/dates';
import { describe, expect, it } from 'vitest';
import { FORMAT, mergeCards, type Card, type CardsData, type Grade, type Review, type Side } from './cards';
import { dueIf, dueOf, lineup, recap, today } from './schedule';

const deck = { id: 'd', name: 'Words', folder: '', template: '', mod: 1 };
const card = (id: string, both = false): Card => ({
  id,
  deck: 'd',
  template: '',
  values: {},
  front: `${id} front`,
  back: `${id} back`,
  both,
  mod: 1
});
const data = (cards: Card[], reviews: Review[] = []): CardsData => ({
  format: FORMAT,
  folders: [],
  templates: [],
  parts: [],
  decks: [deck],
  cards,
  reviews,
  media: []
});
const review = (id: string, cardId: string, rating: Grade, at: number, side: Side = 'f'): Review => ({
  id,
  card: cardId,
  side,
  rating,
  at,
  mod: at
});
const face = (cardId: string, side: Side = 'f') => ({ card: cardId, side });

describe('scheduling', () => {
  const now = new Date(2026, 11, 2, 15, 0, 0).getTime();

  it('brings a card back sooner for Again than for Good', () => {
    const saved = data([card('a')]);
    expect(dueIf(saved, face('a'), 'again', now)).toBeLessThan(dueIf(saved, face('a'), 'good', now));
  });

  it('sends a card you already know to a later day when you press Good', () => {
    const first = new Date(2026, 10, 1, 9, 0, 0).getTime();
    const second = first + 10 * 60_000;
    const saved = data([card('a')], [review('1', 'a', 'good', first), review('2', 'a', 'good', second)]);
    const due = dueIf(saved, face('a'), 'good', now);
    expect(dayOf(due) > dayOf(now)).toBe(true);
    expect(dueIf(saved, face('a'), 'again', now)).toBeLessThan(due);
  });

  it('offers 10 new cards and holds the rest until the next day', () => {
    const cards = Array.from({ length: 11 }, (_, i) => card('c' + i));
    const open = today(data(cards), now);
    expect(open.fresh).toBe(10);
    expect(open.now.map((f) => f.card)).not.toContain('c10');

    const studied = open.now.flatMap((f, i) => [
      review('a' + i, f.card, 'good', now),
      review('b' + i, f.card, 'good', now + 10 * 60_000)
    ]);
    const evening = now + 11 * 60_000;
    expect(dayOf(evening)).toBe(dayOf(now));
    expect(today(data(cards, studied), evening).now.map((f) => f.card)).not.toContain('c10');

    const midnight = new Date(2026, 11, 3, 0, 0, 0).getTime();
    const justBefore = midnight - 60_000;
    expect(new Date(justBefore).toISOString().slice(0, 10)).toBe(new Date(midnight).toISOString().slice(0, 10));
    expect(dayOf(justBefore)).not.toBe(dayOf(midnight));
    expect(today(data(cards, studied), justBefore).now.map((f) => f.card)).not.toContain('c10');
    expect(today(data(cards, studied), midnight).fresh).toBe(1);
    expect(today(data(cards, studied), midnight).now.map((f) => f.card)).toContain('c10');
  });

  it('pauses new cards while an overdue review is waiting', () => {
    const first = new Date(2026, 10, 1, 9, 0, 0).getTime();
    const saved = data(
      [card('old'), card('new')],
      [review('1', 'old', 'good', first), review('2', 'old', 'good', first + 10 * 60_000)]
    );
    const due = dueOf(saved, face('old'));
    expect(due).not.toBeNull();
    expect(due!).toBeLessThan(dateOf(dayOf(now)).getTime());

    const waiting = today(saved, now);
    expect(waiting.now.map((f) => f.card)).toEqual(['old']);
    expect(waiting.fresh).toBe(0);

    const caughtUp = data(saved.cards, [...saved.reviews, review('3', 'old', 'good', now)]);
    const after = today(caughtUp, now + 1000);
    expect(after.now.map((f) => f.card)).toEqual(['new']);
    expect(after.fresh).toBe(1);
  });

  it('brings a short step back after the other cards, and not straight away on its own', () => {
    const pair = data([card('a'), card('b')]);
    const first = today(pair, now).now[0];
    const other = today(pair, now).now[1];
    const answered = data(pair.cards, [review('1', first.card, 'good', now)]);
    expect(lineup(answered, now + 1000, first).map((f) => f.card)).toEqual([other.card, first.card]);
    expect(lineup(data([card('a')], [review('1', 'a', 'again', now)]), now + 1000, face('a'))).toEqual([]);
  });

  it('keeps the two sides of a card on different days', () => {
    const saved = data([card('ab', true)]);
    expect(today(saved, now).now).toEqual([face('ab', 'f')]);

    const seen = data(saved.cards, [review('1', 'ab', 'good', now)]);
    const laterToday = now + 1000;
    const sameDay = today(seen, laterToday);
    expect(sameDay.now.map((f) => f.side)).not.toContain('b');
    expect(sameDay.soon.map((f) => f.side)).not.toContain('b');

    const graduated = data(saved.cards, [
      review('1', 'ab', 'good', now),
      review('2', 'ab', 'good', now + 10 * 60_000)
    ]);
    const nextMorning = new Date(2026, 11, 3, 10, 0, 0).getTime();
    expect(today(graduated, nextMorning).now).toEqual([face('ab', 'b')]);
    expect(today(data([card('one')]), now).now.every((f) => f.side === 'f')).toBe(true);
  });

  it('shows a blank card from the front only', () => {
    const saved = data([card('ab', true)]);
    saved.cards[0].front = 'the [[cat]]';
    expect(today(saved, now).now).toEqual([face('ab', 'f')]);
    expect(today(saved, now).now.some((f) => f.side === 'b')).toBe(false);
  });

  it('merges reviews from two devices and replays both', () => {
    const t1 = new Date(2026, 11, 1, 10, 0, 0).getTime();
    const t2 = t1 + 10 * 60_000;
    const base = data([card('a'), card('b')]);
    const mine = data(base.cards, [review('mine', 'a', 'again', t1)]);
    const theirs = data(base.cards, [review('theirs', 'b', 'good', t2)]);
    const split = mergeCards(base, mine, theirs);
    expect(split.reviews.map((r) => r.card).sort()).toEqual(['a', 'b']);
    expect(dueOf(split, face('a'))).toBe(dueOf(mine, face('a')));
    expect(dueOf(split, face('b'))).toBe(dueOf(theirs, face('b')));

    const clashMine = data([card('a')], [review('m', 'a', 'good', t1)]);
    const clashTheirs = data([card('a')], [review('t', 'a', 'good', t2)]);
    const clash = mergeCards(data([card('a')]), clashMine, clashTheirs);
    const replayed = data([card('a')], [review('m', 'a', 'good', t1), review('t', 'a', 'good', t2)]);
    expect(clash.reviews).toHaveLength(2);
    expect(dueOf(clash, face('a'))).toBe(dueOf(replayed, face('a')));
    expect(dueOf(clash, face('a'))).not.toBe(dueOf(clashTheirs, face('a')));
  });

  it('counts the sitting as learned, good and again', () => {
    const started = new Date(2026, 11, 2, 10, 0, 0).getTime();
    const prior = new Date(2026, 10, 1, 9, 0, 0).getTime();
    const saved = data(
      [card('old'), card('fresh'), card('miss')],
      [
        review('p1', 'old', 'good', prior),
        review('p2', 'old', 'good', prior + 10 * 60_000),
        review('s1', 'old', 'good', started),
        review('s2', 'fresh', 'good', started + 1),
        review('s3', 'miss', 'again', started + 2)
      ]
    );
    const summary = recap(saved, started, started + 9 * 60_000);
    expect(summary.cards).toBe(3);
    expect(summary.minutes).toBe(9);
    expect(summary.decks).toEqual([{ name: 'Words', learned: 1, good: 1, again: 1 }]);
  });
});
