import { merge3, migrateMod, same, type FuwaMeta } from '@fuwa/core/merge';
import { SYNC_LISTS, buriedRow } from './stamp';
import { basicTemplate, stamp } from './template';

/** 7 adds per-card layout parts and shared templates with a Both-ways default. Formats 1–6 still open. */
export const FORMAT = 7;

export type Side = 'f' | 'b';
export type Grade = 'again' | 'good';
export type PartKind = 'text' | 'picture' | 'sound' | 'line' | 'cloze' | 'hint';
export type PartAlign = 'left' | 'center' | 'right';

const KINDS = new Set<PartKind>(['text', 'picture', 'sound', 'line', 'cloze', 'hint']);

/** A named box on a card. `x`, `y`, `w` and `h` are percentages of the card. Owned by `card` or by `template`. */
export interface Part {
  id: string;
  template: string;
  card: string;
  name: string;
  kind: PartKind;
  side: Side;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  align: PartAlign;
  scale: number;
  mod: number;
  _fuwa?: FuwaMeta;
}

export interface Template {
  id: string;
  name: string;
  both: boolean;
  mod: number;
  _fuwa?: FuwaMeta;
}

/** A folder. `parent` is another folder's id, or '' on Home. */
export interface Folder {
  id: string;
  name: string;
  parent: string;
  mod: number;
  _fuwa?: FuwaMeta;
}

/** A deck. `folder` is a folder's id, or '' on Home. */
export interface Deck {
  id: string;
  name: string;
  folder: string;
  template: string;
  mod: number;
  _fuwa?: FuwaMeta;
}

export interface Card {
  id: string;
  deck: string;
  template: string;
  /** Text of each text part, keyed by part id. `front` and `back` are that text joined, for search. */
  values: Record<string, string>;
  front: string;
  back: string;
  both: boolean;
  mod: number;
  _fuwa?: FuwaMeta;
}

export interface Review {
  id: string;
  card: string;
  side: Side;
  rating: Grade;
  at: number;
  mod: number;
  _fuwa?: FuwaMeta;
}

/** A picture or sound. Bytes live in mine/; `data` is only used while importing legacy inline saves or during sync from an older peer. */
export interface MediaFile {
  id: string;
  mime: string;
  name: string;
  data: string;
  mod: number;
  gone?: boolean;
  _fuwa?: FuwaMeta;
}

export interface CardsData {
  format: typeof FORMAT;
  folders: Folder[];
  templates: Template[];
  parts: Part[];
  decks: Deck[];
  cards: Card[];
  reviews: Review[];
  media: MediaFile[];
}

export function emptyCards(): CardsData {
  return { format: FORMAT, folders: [], templates: [], parts: [], decks: [], cards: [], reviews: [], media: [] };
}

export function newId(): string {
  return crypto.randomUUID();
}

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const when = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const ref = (v: unknown): string => (typeof v === 'string' ? v : '');

function cloneFuwa(v: unknown): FuwaMeta | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  return structuredClone(v) as FuwaMeta;
}

function metaOf(o: Record<string, unknown>): { mod: number; _fuwa?: FuwaMeta } {
  const mod = when(o.mod);
  const _fuwa = cloneFuwa(o._fuwa);
  return _fuwa ? { mod, _fuwa } : { mod };
}

/** A tombstone may have no name, day, or text. It still has to stay in the list. */
function buried(o: Record<string, unknown>): boolean {
  return typeof o.id === 'string' && !!o.id && buriedRow({ id: o.id, ...metaOf(o) });
}

function oneFolder(v: unknown): Folder | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const meta = metaOf(o);
  if (buried(o)) return { id: o.id, name: text(o.name, 80) || ' ', parent: ref(o.parent), ...meta };
  const name = text(o.name, 80);
  if (!name) return null;
  return { id: o.id, name, parent: ref(o.parent), ...meta };
}

function oneDeck(v: unknown): Deck | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const meta = metaOf(o);
  if (buried(o)) return { id: o.id, name: text(o.name, 80) || ' ', folder: ref(o.folder), template: ref(o.template), ...meta };
  const name = text(o.name, 80);
  if (!name) return null;
  return { id: o.id, name, folder: ref(o.folder), template: ref(o.template), ...meta };
}

function oneTemplate(v: unknown): Template | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const meta = metaOf(o);
  const both = o.both === true;
  if (buried(o)) return { id: o.id, name: text(o.name, 80) || ' ', both, ...meta };
  const name = text(o.name, 80);
  if (!name) return null;
  return { id: o.id, name, both, ...meta };
}

function pct(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback;
}

function oneAlign(v: unknown): PartAlign {
  return v === 'left' || v === 'right' ? v : 'center';
}

function oneKind(v: unknown): PartKind {
  return typeof v === 'string' && KINDS.has(v as PartKind) ? (v as PartKind) : 'text';
}

function oneScale(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
  return Math.min(3, Math.max(0.5, Math.round(v * 100) / 100));
}

function oneZ(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(999, Math.round(v))) : 0;
}

function onePart(v: unknown): Part | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const meta = metaOf(o);
  const kind = oneKind(o.kind);
  const side = o.side === 'f' || o.side === 'b' ? o.side : 'f';
  const card = ref(o.card);
  const template = ref(o.template);
  const layout = {
    x: pct(o.x, 8),
    y: pct(o.y, 30),
    w: pct(o.w, 84),
    h: pct(o.h, 40),
    z: oneZ(o.z),
    align: oneAlign(o.align),
    scale: oneScale(o.scale)
  };
  if (buried(o)) {
    return { id: o.id, template, card, name: text(o.name, 40) || ' ', kind, side, ...layout, ...meta };
  }
  if (!card && !template) return null;
  const name = text(o.name, 40);
  if (!name) return null;
  if (o.side !== 'f' && o.side !== 'b') return null;
  if (!KINDS.has(kind)) return null;
  return { id: o.id, template, card, name, kind, side, ...layout, ...meta };
}

function valuesOf(v: unknown): Record<string, string> {
  const o = record(v);
  if (!o) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(o)) {
    if (typeof value === 'string' && key) out[key] = value.slice(0, 4000);
  }
  return out;
}

function oneCard(v: unknown): Card | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const meta = metaOf(o);
  const values = valuesOf(o.values);
  if (buried(o)) {
    return { id: o.id, deck: ref(o.deck), template: ref(o.template), values, front: text(o.front, 4000), back: text(o.back, 4000), both: o.both === true, ...meta };
  }
  if (typeof o.deck !== 'string' || !o.deck) return null;
  const front = text(o.front, 4000);
  const back = text(o.back, 4000);
  if (!front && !back && !Object.values(values).some((value) => value.trim())) return null;
  return { id: o.id, deck: o.deck, template: ref(o.template), values, front, back, both: o.both === true, ...meta };
}

function oneReview(v: unknown): Review | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  const meta = metaOf(o);
  if (buried(o)) {
    const side = o.side === 'b' ? 'b' : 'f';
    const rating = o.rating === 'good' ? 'good' : 'again';
    return { id: o.id, card: ref(o.card), side, rating, at: when(o.at) || meta.mod || 1, ...meta };
  }
  if (typeof o.card !== 'string' || !o.card) return null;
  if (o.side !== 'f' && o.side !== 'b') return null;
  if (o.rating !== 'again' && o.rating !== 'good') return null;
  const at = when(o.at);
  if (!at) return null;
  return { id: o.id, card: o.card, side: o.side, rating: o.rating, at, ...meta, mod: meta.mod || at };
}

function unique<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of list) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/**
 * Make the folder tree safe to show. A cycle, or a parent that is gone, sends that folder home.
 * The older move in a cycle loses, so two devices that tucked folders into each other agree.
 */
export function settle(data: CardsData): CardsData {
  const tombFolders = data.folders.filter((f) => buriedRow(f));
  const folders = data.folders.filter((f) => !buriedRow(f)).map((f) => ({ ...f }));
  const byId = new Map(folders.map((f) => [f.id, f]));
  let guard = folders.length + 1;
  while (guard--) {
    const cycle = findCycle(byId);
    if (!cycle) break;
    let loser = cycle[0];
    for (const id of cycle) {
      const a = byId.get(id)!;
      const b = byId.get(loser)!;
      if (a.mod < b.mod || (a.mod === b.mod && a.id < b.id)) loser = id;
    }
    byId.get(loser)!.parent = '';
  }
  for (const folder of folders) {
    if (folder.parent && !byId.has(folder.parent)) folder.parent = '';
  }
  const folderIds = new Set(folders.map((f) => f.id));
  const decks = data.decks.map((d) => (buriedRow(d) ? d : { ...d, folder: d.folder && folderIds.has(d.folder) ? d.folder : '' }));
  const liveDeckIds = new Set(decks.filter((d) => !buriedRow(d)).map((d) => d.id));
  const tombDeckIds = new Set(decks.filter((d) => buriedRow(d)).map((d) => d.id));
  const cards = data.cards.filter((c) => buriedRow(c) || liveDeckIds.has(c.deck) || tombDeckIds.has(c.deck));
  const cardIds = new Set(cards.map((c) => c.id));
  const templateIds = new Set(data.templates.map((t) => t.id));
  return {
    format: FORMAT,
    folders: [...folders, ...tombFolders],
    templates: data.templates,
    parts: data.parts.filter((p) => buriedRow(p) || templateIds.has(p.template) || (p.card && cardIds.has(p.card))),
    decks,
    cards,
    reviews: data.reviews.filter((r) => buriedRow(r) || cardIds.has(r.card)),
    media: data.media.filter(
      (m) =>
        buriedRow(m) ||
        ((m.id.startsWith('img:') || m.id.startsWith('snd:')) && (!m.data || m.data.length <= 5_500_000))
    )
  };
}

function findCycle(map: Map<string, Folder>): string[] | null {
  for (const start of [...map.keys()].sort()) {
    const path: string[] = [];
    const at = new Map<string, number>();
    let id: string = start;
    while (id && map.has(id)) {
      const seen = at.get(id);
      if (seen !== undefined) return path.slice(seen);
      at.set(id, path.length);
      path.push(id);
      id = map.get(id)!.parent;
    }
  }
  return null;
}

export function parseCards(textIn: string): CardsData {
  let raw: unknown;
  try {
    raw = JSON.parse(textIn);
  } catch {
    throw new Error("That isn't Fuwa Cards data.");
  }
  const o = record(raw);
  if (!o) throw new Error("That isn't Fuwa Cards data.");
  // 1 is decks and text. 2 adds the review log. 3 adds folders. 4 adds templates. 5 adds pictures and sounds.
  // 6 keeps version stamps. 7 adds per-card layout and shared template defaults.
  if (
    o.format !== 1 &&
    o.format !== 2 &&
    o.format !== 3 &&
    o.format !== 4 &&
    o.format !== 5 &&
    o.format !== 6 &&
    o.format !== FORMAT
  ) {
    const got = typeof o.format === 'number' ? String(o.format) : 'unknown';
    throw new Error(`This copy of Fuwa Cards uses format ${FORMAT}. That data is format ${got}.`);
  }
  const folders = unique((Array.isArray(o.folders) ? o.folders : []).map(oneFolder).filter((f): f is Folder => !!f));
  const templates = unique((Array.isArray(o.templates) ? o.templates : []).map(oneTemplate).filter((t): t is Template => !!t));
  const parts = unique((Array.isArray(o.parts) ? o.parts : []).map(onePart).filter((p): p is Part => !!p));
  const decks = unique((Array.isArray(o.decks) ? o.decks : []).map(oneDeck).filter((d): d is Deck => !!d));
  const ids = new Set(decks.map((d) => d.id));
  const cards = unique(
    (Array.isArray(o.cards) ? o.cards : []).map(oneCard).filter((c): c is Card => !!c && (buriedRow(c) || ids.has(c.deck)))
  );
  attachBasic(decks, cards, templates, parts);
  const cardIds = new Set(cards.map((c) => c.id));
  const reviews = unique(
    (Array.isArray(o.reviews) ? o.reviews : []).map(oneReview).filter((r): r is Review => !!r && (buriedRow(r) || cardIds.has(r.card)))
  );
  const media = unique((Array.isArray(o.media) ? o.media : []).map(oneMedia).filter((m): m is MediaFile => !!m));
  const migrated = migrateMod({ format: FORMAT, folders, templates, parts, decks, cards, reviews, media }, { lists: [...SYNC_LISTS] });
  return settle(migrated as CardsData);
}

/** Older saves have front and back text and no template. Give each deck a Basic template with stable ids. */
function attachBasic(decks: Deck[], cards: Card[], templates: Template[], parts: Part[]) {
  const have = new Set(templates.map((t) => t.id));
  for (const deck of decks) {
    if (deck.template && have.has(deck.template)) continue;
    const made = basicTemplate(deck.id, deck.mod || 1);
    deck.template = made.template.id;
    templates.push(made.template);
    parts.push(...made.parts);
    have.add(made.template.id);
  }
  const byDeck = new Map(decks.map((d) => [d.id, d]));
  for (const card of cards) {
    if (buriedRow(card)) continue;
    if (!card.template) card.template = byDeck.get(card.deck)?.template || '';
    const front = parts.find((p) => p.template === card.template && p.side === 'f' && p.kind === 'text');
    const back = parts.find((p) => p.template === card.template && p.side === 'b' && p.kind === 'text');
    if (front && card.values[front.id] == null) card.values[front.id] = card.front;
    if (back && card.values[back.id] == null) card.values[back.id] = card.back;
    const stamped = stamp(card, parts);
    card.front = stamped.front || card.front;
    card.back = stamped.back || card.back;
  }
}

function oneMedia(v: unknown): MediaFile | null {
  const o = record(v);
  if (!o || typeof o.id !== 'string' || !o.id) return null;
  if (!o.id.startsWith('img:') && !o.id.startsWith('snd:')) return null;
  const meta = metaOf(o);
  if (buried(o)) return { id: o.id, mime: typeof o.mime === 'string' ? o.mime.split(';')[0].trim().toLowerCase() : '', name: text(o.name, 80) || 'file', data: '', ...meta };
  const mime = typeof o.mime === 'string' ? o.mime.split(';')[0].trim().toLowerCase() : '';
  const name = text(o.name, 80) || 'file';
  const data = typeof o.data === 'string' ? o.data : '';
  if (data.length > 5_500_000) return null;
  if (!mime) return null;
  return { id: o.id, mime, name, data, ...meta };
}

/** Split legacy inline media into metadata plus raw bytes (for tests and migration). */
export function inlineMediaBytes(m: MediaFile): Uint8Array | null {
  if (!m.data) return null;
  try {
    return Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function index<T extends { id: string }>(list: T[] | undefined): Map<string, T> {
  return new Map((list ?? []).map((item) => [item.id, item]));
}

/**
 * A delete of a deck or folder loses to work inside it. merge3 only sees each list,
 * so a deck moved on one device and deleted with its cards on the other would come
 * back empty. Pull the cards (and the folder they still name) back from the side that kept them.
 */
export function mergeCards(base: CardsData | null, mine: CardsData, theirs: CardsData): CardsData {
  const merged = merge3(base, mine, theirs, { lists: ['folders', 'templates', 'parts', 'decks', 'cards', 'reviews', 'media'] });
  const out: CardsData = {
    format: FORMAT,
    folders: merged.folders.map((f) => ({ ...f })),
    templates: (merged.templates ?? []).map((t) => ({ ...t })),
    parts: (merged.parts ?? []).map((p) => ({ ...p })),
    decks: merged.decks.map((d) => ({ ...d })),
    cards: merged.cards.map((c) => ({ ...c, values: { ...c.values } })),
    reviews: merged.reviews.map((r) => ({ ...r })),
    media: (merged.media ?? []).map((m) => ({ ...m }))
  };
  const mineDecks = index(mine.decks);
  const theirDecks = index(theirs.decks);
  const mineCards = index(mine.cards);
  const theirCards = index(theirs.cards);
  const mineReviews = index(mine.reviews);
  const theirReviews = index(theirs.reviews);

  const live = <T extends { id: string }>(row: T | undefined): row is T => !!row && !buriedRow(row);
  const pullDeck = (id: string) => {
    const have = out.decks.find((d) => d.id === id);
    if (have) return;
    const from = [mineDecks.get(id), theirDecks.get(id)].find(live);
    if (from) out.decks.push({ ...from });
  };
  const pullCard = (id: string) => {
    if (out.cards.some((c) => c.id === id)) return;
    const from = [mineCards.get(id), theirCards.get(id)].find(live);
    if (from) out.cards.push({ ...from });
  };

  for (const card of out.cards) {
    if (!buriedRow(card)) pullDeck(card.deck);
  }

  const deckIds = () => new Set(out.decks.filter((d) => !buriedRow(d)).map((d) => d.id));
  const mineDeckIds = new Set(mine.decks.filter((d) => !buriedRow(d)).map((d) => d.id));
  const theirDeckIds = new Set(theirs.decks.filter((d) => !buriedRow(d)).map((d) => d.id));
  for (const [id, card] of mineCards) {
    if (buriedRow(card) || out.cards.some((c) => c.id === id) || theirCards.has(id)) continue;
    if (!deckIds().has(card.deck) || theirDeckIds.has(card.deck)) continue;
    out.cards.push({ ...card });
  }
  for (const [id, card] of theirCards) {
    if (buriedRow(card) || out.cards.some((c) => c.id === id) || mineCards.has(id)) continue;
    if (!deckIds().has(card.deck) || mineDeckIds.has(card.deck)) continue;
    out.cards.push({ ...card });
  }

  for (const review of out.reviews) {
    if (!buriedRow(review)) pullCard(review.card);
  }
  for (const card of out.cards) pullDeck(card.deck);

  const mineCardIds = new Set(mine.cards.filter((c) => !buriedRow(c)).map((c) => c.id));
  const theirCardIds = new Set(theirs.cards.filter((c) => !buriedRow(c)).map((c) => c.id));

  const mineParts = index(mine.parts ?? []);
  const theirParts = index(theirs.parts);
  const pullOwnedPart = (id: string) => {
    if (out.parts.some((p) => p.id === id)) return;
    const from = [mineParts.get(id), theirParts.get(id)].find(live);
    if (from) out.parts.push({ ...from });
  };
  for (const part of out.parts) {
    if (part.card && !buriedRow(part)) pullCard(part.card);
  }
  for (const card of out.cards) {
    for (const part of out.parts) {
      if (part.card === card.id && !buriedRow(part)) pullOwnedPart(part.id);
    }
  }
  const partCardIds = () => new Set(out.cards.filter((c) => !buriedRow(c)).map((c) => c.id));
  for (const [id, part] of mineParts) {
    if (buriedRow(part) || out.parts.some((p) => p.id === id) || theirParts.has(id)) continue;
    if (!part.card || !partCardIds().has(part.card) || theirCardIds.has(part.card)) continue;
    out.parts.push({ ...part });
  }
  for (const [id, part] of theirParts) {
    if (buriedRow(part) || out.parts.some((p) => p.id === id) || mineParts.has(id)) continue;
    if (!part.card || !partCardIds().has(part.card) || mineCardIds.has(part.card)) continue;
    out.parts.push({ ...part });
  }

  const cardIds = () => new Set(out.cards.filter((c) => !buriedRow(c)).map((c) => c.id));
  for (const [id, review] of mineReviews) {
    if (buriedRow(review) || out.reviews.some((r) => r.id === id) || theirReviews.has(id)) continue;
    if (!cardIds().has(review.card) || theirCardIds.has(review.card)) continue;
    out.reviews.push({ ...review });
  }
  for (const [id, review] of theirReviews) {
    if (buriedRow(review) || out.reviews.some((r) => r.id === id) || mineReviews.has(id)) continue;
    if (!cardIds().has(review.card) || mineCardIds.has(review.card)) continue;
    out.reviews.push({ ...review });
  }

  const mineFolders = index(mine.folders);
  const theirFolders = index(theirs.folders);
  const baseDecks = base ? index(base.decks) : null;
  const baseFolders = base ? index(base.folders) : null;
  const changed = <T extends { id: string }>(prior: Map<string, T> | null, item: T) => {
    if (!prior) return true;
    const old = prior.get(item.id);
    return !old || !same(old, item);
  };
  let added = true;
  while (added) {
    added = false;
    const have = new Set(out.folders.map((f) => f.id));
    const want = new Set<string>();
    for (const deck of out.decks) {
      if (deck.folder && !have.has(deck.folder) && changed(baseDecks, deck)) want.add(deck.folder);
    }
    for (const folder of out.folders) {
      if (folder.parent && !have.has(folder.parent) && changed(baseFolders, folder)) want.add(folder.parent);
    }
    for (const id of want) {
      const from = [mineFolders.get(id), theirFolders.get(id)].find(live);
      if (!from || have.has(id)) continue;
      out.folders.push({ ...from });
      added = true;
    }
  }

  return settle(out);
}
