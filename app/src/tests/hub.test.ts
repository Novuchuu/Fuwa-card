import { describe, expect, it } from 'vitest';
import { buildCardsToday } from '$lib/hubToday';
import { cardsHubHandlers } from '$lib/hubHandlers';
import { FORMAT, type CardsData, type Deck } from '$lib/cards';
import { basicTemplate } from '$lib/template';
import { applyRestore, C, hubSnapshot, onboard, ui } from '$lib/store.svelte';
import { buriedRow } from '$lib/stamp';
import { addDeck } from '$lib/tree';

const NOW = new Date('2026-12-15T12:00:00').getTime();

function seedDeck(id: string, name: string): CardsData {
  const { template, parts } = basicTemplate(id, 1);
  const deck: Deck = { id, name, folder: '', template: template.id, mod: 1 };
  return {
    format: FORMAT,
    folders: [],
    templates: [template],
    parts,
    decks: [deck],
    cards: [],
    reviews: [],
    media: [],
  };
}

async function ready(data: CardsData): Promise<void> {
  onboard.done = true;
  onboard.mayPersist = false;
  ui.loaded = true;
  await applyRestore(data);
}

describe('cards hub today', () => {
  it('summarizes due counts per deck', async () => {
    await ready(seedDeck('d1', 'Spanish'));
    const t = buildCardsToday(hubSnapshot(), NOW, null);
    expect(t.app).toBe('cards');
    expect(t.day).toBe('2026-12-15');
    expect(t.decks).toEqual([{ id: 'd1', name: 'Spanish', due: 0, new: 0 }]);
    expect(t.retention).toBe(0.9);
  });
});

describe('cards hub handlers', () => {
  it('adds a card with client id via saveCard', async () => {
    await ready(seedDeck('d1', 'Spanish'));
    const h = cardsHubHandlers();
    const r = await h.card!.add!({
      v: 1,
      id: 'c-test',
      ts: 1,
      from: 'fuwa-hub',
      app: 'cards',
      op: 'add',
      entity: 'card',
      eid: 'cardhub1',
      fields: { deck: 'd1', front: 'hola', back: 'hello' },
    });
    expect(r.ok).toBe(true);
    const card = C.cards.find((c) => c.id === 'cardhub1');
    expect(card?.front).toBe('hola');
    expect(card?.back).toBe('hello');
  });

  it('restores a removed card', async () => {
    const data = addDeck(seedDeck('d1', 'Spanish'), '', 'Other', 'd2', 2);
    await ready(data);
    const h = cardsHubHandlers();
    await h.card!.add!({
      v: 1,
      id: 'c-add',
      ts: 1,
      from: 'fuwa-hub',
      app: 'cards',
      op: 'add',
      entity: 'card',
      eid: 'gone1',
      fields: { deck: 'd1', front: 'a', back: 'b' },
    });
    await h.card!.remove!({
      v: 1,
      id: 'c-rm',
      ts: 2,
      from: 'fuwa-hub',
      app: 'cards',
      op: 'remove',
      entity: 'card',
      eid: 'gone1',
    });
    expect(C.cards.some((c) => c.id === 'gone1')).toBe(false);
    expect(buriedRow(hubSnapshot().cards.find((c) => c.id === 'gone1')!)).toBe(true);
    const rr = await h.card!.restore!({
      v: 1,
      id: 'c-rs',
      ts: 3,
      from: 'fuwa-hub',
      app: 'cards',
      op: 'restore',
      entity: 'card',
      eid: 'gone1',
    });
    expect(rr.ok).toBe(true);
    expect(C.cards.find((c) => c.id === 'gone1')?.front).toBe('a');
  });
});