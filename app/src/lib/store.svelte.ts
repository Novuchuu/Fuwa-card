import { createSaver } from '@fuwa/core/saver.svelte';
import { createSync } from '@fuwa/core/sync.svelte';
import { pushBackup } from '@fuwa/core/native';
import { today as todayDay } from '@fuwa/core/dates';
import { emptyCards, mergeCards, newId, parseCards, type Card, type CardsData, type Deck } from './cards';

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

export async function addCard(deckId: string, front: string, back: string): Promise<Card> {
  if (!C.decks.some((d) => d.id === deckId)) throw new Error('That deck is gone.');
  const card: Card = {
    id: newId(),
    deck: deckId,
    front: front.trim().slice(0, 4000),
    back: back.trim().slice(0, 4000),
    mod: Date.now()
  };
  if (!card.front || !card.back) throw new Error('Write the front and the back.');
  C.cards.push(card);
  await persist();
  return card;
}

export const cardsIn = (deckId: string): Card[] => C.cards.filter((c) => c.deck === deckId);

export const S = createSync<CardsData>({
  appName: 'Fuwa Cards',
  synced: snapshot,
  clean: parseCards,
  merge: mergeCards,
  apply: (d) => {
    C.decks = d.decks;
    C.cards = d.cards;
  },
  saveNow: () => saver.saveNow(),
  onChange: (f) => saver.onChange(f),
  describe: (before, after) => {
    const had = new Set(before.cards.map((c) => c.id));
    const added = after.cards.filter((c) => !had.has(c.id)).length;
    return added ? `${added} new` : '';
  }
});
