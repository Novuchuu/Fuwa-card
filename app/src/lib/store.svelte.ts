import { alive } from '@fuwa/core/merge';
import { createSaver } from '@fuwa/core/saver.svelte';
import { createSync } from '@fuwa/core/sync.svelte';
import { pushBackup } from '@fuwa/core/native';
import { today as todayDay } from '@fuwa/core/dates';
import { emptyCards, mergeCards, newId, parseCards, type Card, type CardsData, type Deck, type Grade, type Review, type Side } from './cards';
import { buriedRow, edit, gone, seenDoc } from './stamp';
import { retarget, stamp } from './template';
import {
  addDeck as putDeck,
  addFolder as putFolder,
  copyCards,
  copyTo,
  forget,
  moveCards,
  moveTo,
  removeCards,
  removeItems,
  rename,
  toggleBoth
} from './tree';

export const C: CardsData = $state(emptyCards());
export const ui = $state({ loaded: false, loadError: '' });

/** The full document, tombstones included. The screen reads `alive()` lists on `C`. */
let saved: CardsData = emptyCards();

function plain(next: CardsData): CardsData {
  return JSON.parse(JSON.stringify(next)) as CardsData;
}

function show(next: CardsData) {
  saved = plain(next);
  const view = plain(next);
  C.format = view.format;
  C.folders = alive(view.folders);
  C.templates = alive(view.templates);
  C.parts = alive(view.parts);
  C.decks = alive(view.decks);
  C.cards = alive(view.cards);
  C.reviews = alive(view.reviews);
  C.media = alive(view.media);
}

const snapshot = (): CardsData => plain(saved);

export const saver = createSaver({ key: 'fuwa-cards', serialize: () => JSON.stringify(snapshot()) });

/** Write now, and tell sync that something changed. */
async function persist(): Promise<void> {
  saver.save();
  pushBackup(() => ({ day: todayDay(), data: JSON.stringify(snapshot()) }));
  if (!(await saver.saveNow())) throw new Error("Couldn't save.");
}

function apply(next: CardsData) {
  seenDoc(next);
  show(next);
}

async function commit(next: CardsData): Promise<void> {
  apply(next);
  await persist();
}

export async function load(): Promise<void> {
  try {
    const text = await saver.load();
    if (text) apply(parseCards(text));
  } catch (e) {
    ui.loadError = (e as Error).message || 'The saved data could not be read.';
  }
  ui.loaded = true;
}

export async function addFolder(parent: string, name: string): Promise<string> {
  const id = newId();
  await commit(putFolder(snapshot(), parent, name, id, Date.now()));
  return id;
}

export async function addDeck(name: string, folder = ''): Promise<Deck> {
  const id = newId();
  await commit(putDeck(snapshot(), folder, name, id, Date.now()));
  const deck = C.decks.find((d) => d.id === id);
  if (!deck) throw new Error('That deck is gone.');
  return deck;
}

export async function renameItem(id: string, name: string): Promise<void> {
  await commit(rename(snapshot(), id, name, Date.now()));
}

export async function moveItems(folderIds: string[], deckIds: string[], dest: string): Promise<void> {
  await commit(moveTo(snapshot(), folderIds, deckIds, dest, Date.now()));
}

export async function copyItems(folderIds: string[], deckIds: string[], dest: string): Promise<void> {
  await commit(copyTo(snapshot(), folderIds, deckIds, dest, newId, Date.now()));
}

export async function deleteItems(folderIds: string[], deckIds: string[]): Promise<void> {
  await commit(removeItems(snapshot(), folderIds, deckIds));
}

export async function saveCard(
  deckId: string,
  values: Record<string, string>,
  both: boolean,
  parts: CardsData['parts'],
  media: CardsData['media'] = []
): Promise<Card> {
  const now = Date.now();
  const deck = C.decks.find((d) => d.id === deckId);
  if (!deck) throw new Error('That deck is gone.');
  const trimmed: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) trimmed[key] = value.trim().slice(0, 4000);
  const drafted = stamp(
    { id: newId(), deck: deckId, template: deck.template, values: trimmed, front: '', back: '', both, mod: 0 },
    parts
  );
  const card = edit(drafted, { deck: deckId, template: deck.template, values: trimmed, front: drafted.front, back: drafted.back, both }, now);
  const hasFile = Object.values(trimmed).some((v) => v.startsWith('img:') || v.startsWith('snd:'));
  if (!card.front && !card.back && !hasFile) throw new Error('Write something on the card.');
  const data = snapshot();
  const known = new Set(data.media.map((m) => m.id));
  await commit({
    ...data,
    parts: [
      ...data.parts.flatMap((p) => {
        if (p.template !== deck.template) return [p];
        if (parts.some((n) => n.id === p.id)) return [];
        if (buriedRow(p)) return [p];
        return [gone(p, now)];
      }),
      ...parts.map((p) => {
        const prev = data.parts.find((old) => old.id === p.id) ?? { ...p, mod: 0 };
        return edit({ ...prev, ...p, template: deck.template }, { template: deck.template, name: p.name, kind: p.kind, side: p.side, x: p.x, y: p.y, w: p.w, h: p.h }, now);
      })
    ],
    templates: data.templates.map((t) => (t.id === deck.template ? edit(t, { name: t.name }, now) : t)),
    cards: [...data.cards, card],
    media: [...data.media, ...media.filter((m) => !known.has(m.id))]
  });
  return card;
}

export async function useTemplate(ids: string[], templateId: string): Promise<void> {
  const now = Date.now();
  const data = snapshot();
  const chosen = new Set(ids);
  await commit({
    ...data,
    cards: data.cards.map((c) => {
      if (!chosen.has(c.id)) return c;
      const next = retarget(c, data.parts, templateId, now);
      return edit(c, { template: next.template, values: next.values, front: next.front, back: next.back }, now);
    })
  });
}

export const cardsIn = (deckId: string): Card[] => C.cards.filter((c) => c.deck === deckId);

export async function relocateCards(ids: string[], deckId: string): Promise<void> {
  await commit(moveCards(snapshot(), ids, deckId, Date.now()));
}

export async function duplicateCards(ids: string[], deckId: string): Promise<void> {
  await commit(copyCards(snapshot(), ids, deckId, newId, Date.now()));
}

export async function deleteCards(ids: string[]): Promise<void> {
  await commit(removeCards(snapshot(), ids));
}

export async function startOver(ids: string[]): Promise<void> {
  await commit(forget(snapshot(), ids));
}

export async function changeDirection(ids: string[]): Promise<void> {
  await commit(toggleBoth(snapshot(), ids, Date.now()));
}

export async function answer(cardId: string, side: Side, rating: Grade, at = Date.now()): Promise<void> {
  const card = C.cards.find((c) => c.id === cardId);
  if (!card) throw new Error('That card is gone.');
  if (side === 'b' && !card.both) throw new Error('That side is off.');
  const data = snapshot();
  const review: Review = edit({ id: newId(), card: cardId, side, rating, at, mod: 0 }, { card: cardId, side, rating, at }, at);
  await commit({ ...data, reviews: [...data.reviews, review] });
}

export const S = createSync<CardsData>({
  appName: 'Fuwa Cards',
  appSlug: 'fuwa-cards',
  synced: snapshot,
  clean: parseCards,
  merge: mergeCards,
  apply,
  saveNow: () => saver.saveNow(),
  onChange: (f) => saver.onChange(f),
  describe: (before, after) => {
    const had = new Set(before.cards.filter((c) => !buriedRow(c)).map((c) => c.id));
    const added = after.cards.filter((c) => !buriedRow(c) && !had.has(c.id)).length;
    const hadR = new Set((before.reviews ?? []).filter((r) => !buriedRow(r)).map((r) => r.id));
    const studied = (after.reviews ?? []).filter((r) => !buriedRow(r) && !hadR.has(r.id)).length;
    if (added && studied) return `${added} new, ${studied} studied`;
    if (added) return `${added} new`;
    if (studied) return studied === 1 ? '1 studied' : `${studied} studied`;
    return '';
  }
});

/** Sync with every paired device. Used when the app opens because of a wake, or when Android says a tick is due. */
export async function syncQuietly(): Promise<void> {
  await S.refreshPeers();
  for (const peer of [...S.sync.peers]) {
    try {
      await S.syncWith(peer.id);
    } catch {
      /* the next device, or the next time this one opens */
    }
  }
}
