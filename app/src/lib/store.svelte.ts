import { createSaver } from '@fuwa/core/saver.svelte';
import { createSync } from '@fuwa/core/sync.svelte';
import { pushBackup } from '@fuwa/core/native';
import { today as todayDay } from '@fuwa/core/dates';
import { emptyCards, mergeCards, newId, parseCards, type Card, type CardsData, type Deck, type Grade, type Side } from './cards';

export const C: CardsData = $state(emptyCards());
export const ui = $state({ loaded: false, loadError: '' });

const snapshot = (): CardsData => $state.snapshot(C) as CardsData;

export const saver = createSaver({ key: 'fuwa-cards', serialize: () => JSON.stringify(snapshot()) });

/** Write now, and tell sync that something changed. */
async function persist(): Promise<void> {
  saver.save();
  pushBackup(() => ({ day: todayDay(), data: JSON.stringify(snapshot()) }));
  if (!(await saver.saveNow())) throw new Error("Couldn't save.");
}

export async function load(): Promise<void> {
  try {
    const text = await saver.load();
    if (text) {
      const next = parseCards(text);
      C.decks = next.decks;
      C.cards = next.cards;
      C.reviews = next.reviews;
    }
  } catch (e) {
    ui.loadError = (e as Error).message || 'The saved data could not be read.';
  }
  ui.loaded = true;
}

export async function addDeck(name: string): Promise<Deck> {
  const deck: Deck = { id: newId(), name: name.trim().slice(0, 80), mod: Date.now() };
  if (!deck.name) throw new Error('Give the deck a name.');
  C.decks.push(deck);
  await persist();
  return deck;
}

export async function addCard(deckId: string, front: string, back: string, both = false): Promise<Card> {
  if (!C.decks.some((d) => d.id === deckId)) throw new Error('That deck is gone.');
  const card: Card = {
    id: newId(),
    deck: deckId,
    front: front.trim().slice(0, 4000),
    back: back.trim().slice(0, 4000),
    both,
    mod: Date.now()
  };
  if (!card.front || !card.back) throw new Error('Write the front and the back.');
  C.cards.push(card);
  await persist();
  return card;
}

export const cardsIn = (deckId: string): Card[] => C.cards.filter((c) => c.deck === deckId);

export async function answer(cardId: string, side: Side, rating: Grade, at = Date.now()): Promise<void> {
  const card = C.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('That card is gone.');
  if (side === 'b' && !card.both) throw new Error('That side is off.');
  C.reviews.push({ id: newId(), card: cardId, side, rating, at, mod: at });
  await persist();
}

export const S = createSync<CardsData>({
  appName: 'Fuwa Cards',
  synced: snapshot,
  clean: parseCards,
  merge: mergeCards,
  apply: (d) => {
    C.decks = d.decks;
    C.cards = d.cards;
    C.reviews = d.reviews;
  },
  saveNow: () => saver.saveNow(),
  onChange: (f) => saver.onChange(f),
  describe: (before, after) => {
    const had = new Set(before.cards.map((c) => c.id));
    const added = after.cards.filter((c) => !had.has(c.id)).length;
    const hadR = new Set((before.reviews ?? []).map((r) => r.id));
    const studied = (after.reviews ?? []).filter((r) => !hadR.has(r.id)).length;
    if (added && studied) return `${added} new, ${studied} studied`;
    if (added) return `${added} new`;
    if (studied) return studied === 1 ? '1 studied' : `${studied} studied`;
    return '';
  }
});
