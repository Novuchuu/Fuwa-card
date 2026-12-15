import type { Card, CardsData, Deck, Folder } from './cards';
import { buriedRow, edit, gone } from './stamp';
import { basicTemplate } from './template';

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

export function foldersIn(data: CardsData, parent: string): Folder[] {
  return data.folders.filter((f) => !buriedRow(f) && f.parent === parent).sort(byName);
}

export function decksIn(data: CardsData, folder: string): Deck[] {
  return data.decks.filter((d) => !buriedRow(d) && d.folder === folder).sort(byName);
}

/** This folder and every folder inside it. Home (`''`) is not a folder id. */
export function folderTree(data: CardsData, ids: string[]): Set<string> {
  const out = new Set<string>();
  const walk = (id: string) => {
    if (!id || out.has(id)) return;
    out.add(id);
    for (const child of data.folders) if (child.parent === id) walk(child.id);
  };
  ids.forEach(walk);
  return out;
}

/** Deck ids in a folder, including nested folders. `''` is every deck. */
export function decksUnder(data: CardsData, folderId: string): string[] {
  if (!folderId) return data.decks.map((d) => d.id);
  const folders = folderTree(data, [folderId]);
  return data.decks.filter((d) => !buriedRow(d) && folders.has(d.folder)).map((d) => d.id);
}

export function crumbs(data: CardsData, folderId: string): { id: string; name: string }[] {
  const trail: { id: string; name: string }[] = [];
  const seen = new Set<string>();
  let id = folderId;
  while (id && !seen.has(id)) {
    seen.add(id);
    const folder = data.folders.find((f) => f.id === id);
    if (!folder) break;
    trail.push({ id: folder.id, name: folder.name });
    id = folder.parent;
  }
  return [{ id: '', name: 'Home' }, ...trail.reverse()];
}

export interface Place {
  id: string;
  name: string;
  depth: number;
  disabled: boolean;
}

/** Where a folder or deck can move. A folder cannot land inside itself. */
export function folderPlaces(data: CardsData, movingFolderIds: string[]): Place[] {
  const blocked = folderTree(data, movingFolderIds);
  const out: Place[] = [{ id: '', name: 'Home', depth: 0, disabled: false }];
  const walk = (parent: string, depth: number) => {
    for (const folder of foldersIn(data, parent)) {
      out.push({ id: folder.id, name: folder.name, depth, disabled: blocked.has(folder.id) });
      walk(folder.id, depth + 1);
    }
  };
  walk('', 1);
  return out;
}

export function deckPlaces(data: CardsData): { id: string; name: string; where: string }[] {
  return [...data.decks].sort(byName).map((deck) => ({ id: deck.id, name: deck.name, where: where(data, deck.folder) }));
}

function where(data: CardsData, folderId: string): string {
  return crumbs(data, folderId)
    .map((c) => c.name)
    .join(' · ');
}

function requireName(name: string): string {
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) throw new Error('Give it a name.');
  return trimmed;
}

function requireFolder(data: CardsData, folder: string) {
  if (folder && !data.folders.some((f) => f.id === folder && !buriedRow(f))) throw new Error('That folder is gone.');
}

function born<T extends { id: string }>(row: T, wall: number): T {
  const copy = { ...row } as T & { _fuwa?: unknown };
  delete copy._fuwa;
  const { id, ...fields } = copy;
  return edit({ id } as T, fields as Record<string, unknown>, wall);
}

export function addFolder(data: CardsData, parent: string, name: string, id: string, now: number): CardsData {
  requireFolder(data, parent);
  const trimmed = requireName(name);
  const folder = edit({ id, name: trimmed, parent, mod: 0 }, { name: trimmed, parent }, now);
  return { ...data, folders: [...data.folders, folder] };
}

export function addDeck(data: CardsData, folder: string, name: string, id: string, now: number): CardsData {
  requireFolder(data, folder);
  const made = basicTemplate(id, now);
  const trimmed = requireName(name);
  const deck = edit({ id, name: trimmed, folder, template: made.template.id, mod: 0 }, { name: trimmed, folder, template: made.template.id }, now);
  const template = edit({ ...made.template, mod: 0 }, { name: made.template.name }, now);
  const parts = made.parts.map((part) =>
    edit(
      { ...part, mod: 0 },
      {
        template: part.template,
        card: part.card,
        name: part.name,
        kind: part.kind,
        side: part.side,
        x: part.x,
        y: part.y,
        w: part.w,
        h: part.h,
        z: part.z,
        align: part.align,
        scale: part.scale
      },
      now
    )
  );
  return { ...data, templates: [...data.templates, template], parts: [...data.parts, ...parts], decks: [...data.decks, deck] };
}

export function rename(data: CardsData, id: string, name: string, now: number): CardsData {
  const next = requireName(name);
  if (data.folders.some((f) => f.id === id && !buriedRow(f))) {
    return { ...data, folders: data.folders.map((f) => (f.id === id && !buriedRow(f) ? edit(f, { name: next }, now) : f)) };
  }
  if (data.decks.some((d) => d.id === id && !buriedRow(d))) {
    return { ...data, decks: data.decks.map((d) => (d.id === id && !buriedRow(d) ? edit(d, { name: next }, now) : d)) };
  }
  throw new Error('That one is gone.');
}

function rootsOf(data: CardsData, folderIds: string[]): string[] {
  const selected = new Set(folderIds);
  return folderIds.filter((id) => {
    const seen = new Set<string>();
    let parent = data.folders.find((f) => f.id === id)?.parent ?? '';
    while (parent && !seen.has(parent)) {
      if (selected.has(parent)) return false;
      seen.add(parent);
      parent = data.folders.find((f) => f.id === parent)?.parent ?? '';
    }
    return data.folders.some((f) => f.id === id);
  });
}

export function moveTo(data: CardsData, folderIds: string[], deckIds: string[], dest: string, now: number): CardsData {
  requireFolder(data, dest);
  const moving = folderTree(data, folderIds);
  if (dest && moving.has(dest)) throw new Error("A folder can't go inside itself.");
  const roots = new Set(rootsOf(data, folderIds));
  const chosen = new Set(deckIds);
  return {
    ...data,
    folders: data.folders.map((f) => (roots.has(f.id) && !buriedRow(f) ? edit(f, { parent: dest }, now) : f)),
    decks: data.decks.map((d) => (chosen.has(d.id) && !moving.has(d.folder) && !buriedRow(d) ? edit(d, { folder: dest }, now) : d))
  };
}

function copyDeck(
  data: CardsData,
  deck: Deck,
  folder: string,
  idFn: () => string,
  now: number
): { deck: Deck; cards: Card[]; template: CardsData['templates'][number] | null; parts: CardsData['parts'] } {
  const id = idFn();
  const source = data.parts.filter((p) => p.template === deck.template);
  const templateId = source.length ? idFn() : '';
  const map = new Map<string, string>();
  const parts = source.filter((p) => !buriedRow(p)).map((p) => {
    const pid = idFn();
    map.set(p.id, pid);
    return born({ ...p, id: pid, template: templateId }, now);
  });
  const sourceTpl = data.templates.find((t) => t.id === deck.template);
  const template = templateId
    ? born({ id: templateId, name: sourceTpl?.name || 'Basic', both: sourceTpl?.both === true, mod: now }, now)
    : null;
  return {
    deck: born({ id, name: deck.name, folder, template: templateId, mod: now }, now),
    cards: data.cards
      .filter((c) => c.deck === deck.id && !buriedRow(c))
      .map((c) => {
        const cid = idFn();
        const ownMap = new Map<string, string>();
        const owned = data.parts.filter((p) => p.card === c.id && !buriedRow(p));
        for (const part of owned) {
          const pid = idFn();
          ownMap.set(part.id, pid);
          parts.push(born({ ...part, id: pid, card: cid, template: '', mod: now }, now));
        }
        const values: Record<string, string> = {};
        for (const [key, value] of Object.entries(c.values || {})) {
          values[ownMap.get(key) ?? map.get(key) ?? key] = value;
        }
        return born({ ...c, id: cid, deck: id, template: templateId || c.template, values }, now);
      }),
    template,
    parts
  };
}

export function copyTo(
  data: CardsData,
  folderIds: string[],
  deckIds: string[],
  dest: string,
  idFn: () => string,
  now: number
): CardsData {
  requireFolder(data, dest);
  const folders = [...data.folders];
  const decks = [...data.decks];
  const cards = [...data.cards];
  const templates = [...data.templates];
  const parts = [...data.parts];
  const keep = (made: ReturnType<typeof copyDeck>) => {
    if (made.template) templates.push(made.template);
    parts.push(...made.parts);
    decks.push(made.deck);
    cards.push(...made.cards);
  };
  const copied = new Map<string, string>();
  const queue = rootsOf(data, folderIds).map((id) => ({ id, parent: dest }));
  while (queue.length) {
    const item = queue.shift()!;
    const folder = data.folders.find((f) => f.id === item.id);
    if (!folder || copied.has(folder.id) || buriedRow(folder)) continue;
    const id = idFn();
    copied.set(folder.id, id);
    folders.push(born({ id, name: folder.name, parent: item.parent, mod: now }, now));
    for (const child of data.folders) if (child.parent === folder.id) queue.push({ id: child.id, parent: id });
    for (const deck of data.decks) {
      if (deck.folder !== folder.id) continue;
      keep(copyDeck(data, deck, id, idFn, now));
    }
  }
  for (const deckId of deckIds) {
    const deck = data.decks.find((d) => d.id === deckId);
    if (!deck || buriedRow(deck) || copied.has(deck.folder)) continue;
    keep(copyDeck(data, deck, dest, idFn, now));
  }
  return { ...data, folders, decks, cards, templates, parts };
}

export function removeItems(data: CardsData, folderIds: string[], deckIds: string[]): CardsData {
  const goneFolders = folderTree(data, folderIds);
  const goneDecks = new Set(
    data.decks.filter((d) => !buriedRow(d) && (deckIds.includes(d.id) || goneFolders.has(d.folder))).map((d) => d.id)
  );
  const dropCard = (c: Card) => !buriedRow(c) && goneDecks.has(c.deck);
  const liveCards = data.cards.filter((c) => !dropCard(c) && !buriedRow(c));
  const cardIds = new Set(liveCards.map((c) => c.id));
  const liveDecks = data.decks.filter((d) => !buriedRow(d) && !goneDecks.has(d.id));
  const liveCardIds = new Set(liveCards.map((c) => c.id));
  const usedTemplates = new Set([...liveDecks.map((d) => d.template), ...liveCards.map((c) => c.template)]);
  return {
    ...data,
    folders: data.folders.map((f) => (goneFolders.has(f.id) && !buriedRow(f) ? gone(f) : f)),
    decks: data.decks.map((d) => (goneDecks.has(d.id) && !buriedRow(d) ? gone(d) : d)),
    templates: data.templates.map((t) => (!usedTemplates.has(t.id) && !buriedRow(t) ? gone(t) : t)),
    parts: data.parts.map((p) => {
      if (buriedRow(p)) return p;
      if (p.card) return liveCardIds.has(p.card) ? p : gone(p);
      return usedTemplates.has(p.template) ? p : gone(p);
    }),
    cards: data.cards.map((c) => (dropCard(c) ? gone(c) : c)),
    reviews: data.reviews.map((r) => (!cardIds.has(r.card) && !buriedRow(r) ? gone(r) : r))
  };
}

export function moveCards(data: CardsData, ids: string[], deckId: string, now: number): CardsData {
  if (!data.decks.some((d) => d.id === deckId)) throw new Error('That deck is gone.');
  const chosen = new Set(ids);
  return {
    ...data,
    cards: data.cards.map((c) => (chosen.has(c.id) && !buriedRow(c) ? edit(c, { deck: deckId }, now) : c))
  };
}

export function copyCards(data: CardsData, ids: string[], deckId: string, idFn: () => string, now: number): CardsData {
  if (!data.decks.some((d) => d.id === deckId)) throw new Error('That deck is gone.');
  const chosen = new Set(ids);
  const extraParts: CardsData['parts'] = [];
  const copies = data.cards
    .filter((c) => chosen.has(c.id) && !buriedRow(c))
    .map((c) => {
      const id = idFn();
      const map = new Map<string, string>();
      for (const part of data.parts.filter((p) => p.card === c.id && !buriedRow(p))) {
        const pid = idFn();
        map.set(part.id, pid);
        extraParts.push(
          born(
            {
              ...part,
              id: pid,
              card: id,
              template: '',
              mod: now
            },
            now
          )
        );
      }
      const values: Record<string, string> = {};
      for (const [key, value] of Object.entries(c.values || {})) values[map.get(key) ?? key] = value;
      return born({ ...c, id, deck: deckId, values }, now);
    });
  return { ...data, cards: [...data.cards, ...copies], parts: [...data.parts, ...extraParts] };
}

function buryCardKeepBody(c: Card, now: number): Card {
  const tomb = gone(c, now);
  return { ...tomb, deck: c.deck, template: c.template, values: c.values, front: c.front, back: c.back, both: c.both };
}

function buryPartKeepBody(p: CardsData['parts'][number], now: number): CardsData['parts'][number] {
  const tomb = gone(p, now);
  return { ...tomb, template: p.template, card: p.card, name: p.name, kind: p.kind, side: p.side, x: p.x, y: p.y, w: p.w, h: p.h, z: p.z, align: p.align, scale: p.scale };
}

export function removeCards(data: CardsData, ids: string[]): CardsData {
  const chosen = new Set(ids);
  const now = Date.now();
  const cards = data.cards.map((c) => (chosen.has(c.id) && !buriedRow(c) ? buryCardKeepBody(c, now) : c));
  const kept = new Set(cards.filter((c) => !buriedRow(c)).map((c) => c.id));
  return {
    ...data,
    cards,
    parts: data.parts.map((p) => (p.card && chosen.has(p.card) && !buriedRow(p) ? buryPartKeepBody(p, now) : p)),
    reviews: data.reviews.map((r) => (!kept.has(r.card) && !buriedRow(r) ? gone(r, now) : r))
  };
}

/** Undo a soft delete from the tombstone list. The restore syncs as a new edit. */
export function restoreCards(data: CardsData, ids: string[], now: number): CardsData {
  const chosen = new Set(ids);
  const cards = data.cards.map((c) => {
    if (!chosen.has(c.id) || !buriedRow(c)) return c;
    return born(c, now);
  });
  return {
    ...data,
    cards,
    parts: data.parts.map((p) => {
      if (!p.card || !chosen.has(p.card) || !buriedRow(p)) return p;
      return born(p, now);
    }),
    reviews: data.reviews.map((r) => {
      if (!chosen.has(r.card) || !buriedRow(r)) return r;
      return born(r, now);
    }),
  };
}

export function forget(data: CardsData, ids: string[]): CardsData {
  const chosen = new Set(ids);
  return { ...data, reviews: data.reviews.map((r) => (chosen.has(r.card) && !buriedRow(r) ? gone(r) : r)) };
}

export function toggleBoth(data: CardsData, ids: string[], now: number): CardsData {
  const chosen = new Set(ids);
  return {
    ...data,
    cards: data.cards.map((c) => (chosen.has(c.id) && !buriedRow(c) ? edit(c, { both: !c.both }, now) : c))
  };
}
