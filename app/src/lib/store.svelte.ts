import { alive } from '@fuwa/core/merge';
import { createSaver } from '@fuwa/core/saver.svelte';
import { createSync } from '@fuwa/core/sync.svelte';
import { pushBackup } from '@fuwa/core/native';
import { today as todayDay } from '@fuwa/core/dates';
import { emptyCards, mergeCards, newId, parseCards, type Card, type CardsData, type Deck, type Grade, type Review, type Side } from './cards';
import { buriedRow, edit, seenDoc } from './stamp';
import { retarget, stamp } from './template';
import { materializeImport, type ParsedCard } from './textImport';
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
  restoreCards,
  toggleBoth
} from './tree';
import { inferOnboarded, mayPersistState } from './onboarding';
import { absorbInlineMedia, migrateInlineMedia, retryMissingMedia, stripMediaBytes } from './mine.svelte';

/** First-run finished: allow saving. Not part of the synced decks. */
export const onboard = $state({ done: false, mayPersist: false });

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

let persistOnboarded = false;

function persistJson(): string {
  return JSON.stringify({
    ...stripMediaBytes(snapshot()),
    onboarded: persistOnboarded || onboard.done
  });
}

export const saver = createSaver({
  key: 'fuwa-cards',
  serialize: persistJson
});

/** Write now, and tell sync that something changed. */
async function persist(): Promise<void> {
  if (!onboard.mayPersist) return;
  saver.save();
  pushBackup(() => ({ day: todayDay(), data: JSON.stringify(snapshot()) }));
  if (!(await saver.saveNow())) throw new Error("Couldn't save.");
}

/** Write now after Hub commands or other batch edits. */
export async function saveNow(): Promise<void> {
  if (!onboard.mayPersist) return;
  saver.save();
  await saver.saveNow();
}

export function onChange(fn: () => void): () => void {
  return saver.onChange(fn);
}

/** Full document, tombstones included (Hub handlers and tests). */
export function hubSnapshot(): CardsData {
  return snapshot();
}

function applyLocal(next: CardsData) {
  seenDoc(next);
  show(next);
}

async function applyFull(next: CardsData) {
  await absorbInlineMedia(next);
  applyLocal(next);
}

async function commit(next: CardsData): Promise<void> {
  await applyFull(next);
  await persist();
}

export async function load(): Promise<void> {
  try {
    const text = await saver.load();
    if (text) {
      let raw: unknown = null;
      try {
        raw = JSON.parse(text);
      } catch {
        raw = null;
      }
      onboard.done = inferOnboarded(raw);
      onboard.mayPersist = mayPersistState(onboard.done);
      const parsed = parseCards(text);
      await applyFull(parsed);
      if (onboard.mayPersist && (await migrateInlineMedia(saved))) await persist();
    }
  } catch (e) {
    ui.loadError = (e as Error).message || 'The saved data could not be read.';
  }
  ui.loaded = true;
}

export async function prepareFreshStart(): Promise<void> {
  if (onboard.done) {
    blockSyncApplyLocal = false;
    return;
  }
  blockSyncApplyLocal = true;
  try {
    supersedeSyncApply();
    await drainSyncApply();
    applyLocal(emptyCards());
  } catch (e) {
    blockSyncApplyLocal = false;
    throw e;
  }
}

/** First-run finished: allow saving. */
export async function completeOnboarding(): Promise<void> {
  if (onboard.done) {
    blockSyncApplyLocal = false;
    return;
  }
  if (finishingOnboarding) return finishingOnboarding;
  finishingOnboarding = (async () => {
    if (!blockSyncApplyLocal) blockSyncApplyLocal = true;
    try {
      await drainSyncApply();
      if (syncApplyBlocksSave()) throw new Error("Synced data couldn't be applied on this device.");
      onboard.mayPersist = true;
      persistOnboarded = true;
      try {
        await persist();
        onboard.done = true;
      } catch (e) {
        persistOnboarded = false;
        onboard.mayPersist = false;
        throw e;
      } finally {
        if (!onboard.done) persistOnboarded = false;
      }
    } finally {
      blockSyncApplyLocal = false;
      supersedeSyncApply();
    }
  })();
  try {
    await finishingOnboarding;
    finishingOnboarding = null;
  } catch (e) {
    finishingOnboarding = null;
    throw e;
  }
}

/** Onboarding restore: load a backup into the live library (before onboarding is marked done). */
export async function applyRestore(data: CardsData): Promise<void> {
  await applyFull(data);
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

function partPatch(p: CardsData['parts'][number]): Record<string, unknown> {
  return {
    template: p.template,
    card: p.card,
    name: p.name,
    kind: p.kind,
    side: p.side,
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
    z: p.z,
    align: p.align,
    scale: p.scale
  };
}

export async function saveCard(
  deckId: string,
  cardId: string,
  templateId: string,
  values: Record<string, string>,
  both: boolean,
  parts: CardsData['parts'],
  media: CardsData['media'] = []
): Promise<Card> {
  const now = Date.now();
  if (!C.decks.some((d) => d.id === deckId)) throw new Error('That deck is gone.');
  const trimmed: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) trimmed[key] = value.trim().slice(0, 4000);
  const owned = parts.map((p) => ({ ...p, card: cardId, template: '' }));
  const drafted = stamp({ id: cardId, deck: deckId, template: templateId, values: trimmed, front: '', back: '', both, mod: 0 }, owned);
  const card = edit(
    drafted,
    { deck: deckId, template: templateId, values: trimmed, front: drafted.front, back: drafted.back, both },
    now
  );
  const hasFile = Object.values(trimmed).some((v) => v.startsWith('img:') || v.startsWith('snd:'));
  if (!card.front && !card.back && !hasFile) throw new Error('Write something on the card.');
  const data = snapshot();
  const known = new Set(data.media.map((m) => m.id));
  await commit({
    ...data,
    parts: [
      ...data.parts.filter((p) => p.card !== cardId),
      ...owned.map((p) => {
        const prev = data.parts.find((old) => old.id === p.id) ?? { ...p, mod: 0 };
        return edit({ ...prev, ...p }, partPatch(p), now);
      })
    ],
    cards: [...data.cards.filter((c) => c.id !== cardId), card],
    media: [...data.media, ...media.filter((m) => !known.has(m.id))]
  });
  return card;
}

export async function importCards(deckId: string, drafts: ParsedCard[]): Promise<number> {
  const now = Date.now();
  const deck = C.decks.find((d) => d.id === deckId);
  if (!deck) throw new Error('That deck is gone.');
  const templateId = deck.template;
  let data = snapshot();
  let added = 0;
  for (const draft of drafts) {
    const cardId = newId();
    const { parts, values, both } = materializeImport(cardId, draft, now);
    const owned = parts.map((p) => ({ ...p, card: cardId, template: '' }));
    const drafted = stamp(
      { id: cardId, deck: deckId, template: templateId, values, front: '', back: '', both, mod: 0 },
      owned
    );
    if (!drafted.front && !drafted.back) continue;
    const card = edit(
      drafted,
      { deck: deckId, template: templateId, values: drafted.values, front: drafted.front, back: drafted.back, both },
      now
    );
    data = {
      ...data,
      parts: [
        ...data.parts.filter((p) => p.card !== cardId),
        ...owned.map((p) => {
          const prev = data.parts.find((old) => old.id === p.id) ?? { ...p, mod: 0 };
          return edit({ ...prev, ...p }, partPatch(p), now);
        })
      ],
      cards: [...data.cards, card]
    };
    added++;
  }
  if (added) await commit(data);
  return added;
}

export async function saveTemplate(
  name: string,
  both: boolean,
  parts: CardsData['parts']
): Promise<string> {
  const now = Date.now();
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) throw new Error('Name the template.');
  const id = newId();
  const template = edit({ id, name: trimmed, both, mod: 0 }, { name: trimmed, both }, now);
  const tplParts = parts.map((p, index) => {
    const row = {
      ...p,
      id: newId(),
      template: id,
      card: '',
      z: p.z ?? index,
      mod: 0
    };
    return edit(row, partPatch(row), now);
  });
  const data = snapshot();
  await commit({
    ...data,
    templates: [...data.templates, template],
    parts: [...data.parts, ...tplParts]
  });
  return id;
}

export async function useTemplate(ids: string[], templateId: string): Promise<void> {
  const now = Date.now();
  const data = snapshot();
  const chosen = new Set(ids);
  let parts = [...data.parts];
  const cards = data.cards.map((c) => {
    if (!chosen.has(c.id)) return c;
    const { card, parts: cloned } = retarget(c, parts, templateId, now);
    parts = [...parts.filter((p) => p.card !== c.id), ...cloned];
    const tpl = data.templates.find((t) => t.id === templateId);
    return edit(
      c,
      { template: card.template, values: card.values, front: card.front, back: card.back, both: tpl?.both === true },
      now
    );
  });
  await commit({ ...data, cards, parts });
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

export async function restoreDeletedCards(ids: string[]): Promise<void> {
  await commit(restoreCards(snapshot(), ids, Date.now()));
}

export async function hubCommit(next: CardsData): Promise<void> {
  await commit(next);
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

let syncApply: Promise<void> = Promise.resolve();
let syncApplyToken = 0;
let syncApplyFailedToken = -1;
let blockSyncApplyLocal = false;
let finishingOnboarding: Promise<void> | null = null;

function supersedeSyncApply(): void {
  syncApplyToken++;
  syncApplyFailedToken = -1;
}

function syncApplyBlocksSave(): boolean {
  return syncApplyFailedToken === syncApplyToken;
}

async function drainSyncApply(): Promise<void> {
  await syncApply;
}

function queueSyncApply(next: CardsData): void {
  const token = syncApplyToken;
  const blocked = blockSyncApplyLocal;
  syncApply = syncApply.then(async () => {
    if (token !== syncApplyToken) return;
    try {
      await absorbInlineMedia(next);
      if (token !== syncApplyToken) return;
      if (blocked) return;
      applyLocal(next);
      if (token === syncApplyToken) syncApplyFailedToken = -1;
    } catch {
      if (blocked) return;
      if (token === syncApplyToken) syncApplyFailedToken = token;
    }
  });
}

const engine = createSync<CardsData>({
  appName: 'Fuwa Cards',
  appSlug: 'fuwa-cards',
  synced: snapshot,
  clean: parseCards,
  merge: mergeCards,
  apply: (d) => {
    queueSyncApply(d);
  },
  saveNow: async () => {
    await syncApply;
    if (syncApplyBlocksSave()) return false;
    if (!onboard.mayPersist) return true;
    return saver.saveNow();
  },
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

const syncWithInner = engine.syncWith;
engine.syncWith = async (id) => {
  const result = await syncWithInner(id);
  if (result === 'done') retryMissingMedia();
  return result;
};

export const S = engine;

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
  await S.awayFolderTick();
}
