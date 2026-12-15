import type { HubApplyResult, HubCommand, HubHandlerMap } from '@fuwa/core/hub';
import { materializeImport } from './textImport';
import { buriedRow } from './stamp';
import { addDeck as putDeck, removeItems, rename } from './tree';
import type { Card } from './cards';
import { C, deleteCards, hubCommit, hubSnapshot, restoreDeletedCards, saveCard } from './store.svelte';

function rowCard(id: string): Card | undefined {
  return hubSnapshot().cards.find((c) => c.id === id);
}

function rowDeck(id: string) {
  return hubSnapshot().decks.find((d) => d.id === id);
}

function modOf(row: { mod?: number } | undefined): number | null {
  return row ? (row.mod ?? null) : null;
}

function conflict(cmd: HubCommand): boolean {
  const want = cmd.base?.mod;
  if (want === undefined) return false;
  const row = cmd.entity === 'card' ? rowCard(cmd.eid!) : rowDeck(cmd.eid!);
  const got = modOf(row);
  return got !== null && got !== want;
}

function strField(cmd: HubCommand, key: string): string {
  const v = cmd.fields?.[key];
  return typeof v === 'string' ? v : '';
}

function boolField(cmd: HubCommand, key: string): boolean | undefined {
  const v = cmd.fields?.[key];
  if (v === true || v === false) return v;
  return undefined;
}

async function upsertTextCard(deckId: string, cardId: string, front: string, back: string, hint: string, both?: boolean): Promise<void> {
  const deck = C.decks.find((d) => d.id === deckId);
  if (!deck) throw new Error('missing deck');
  const now = Date.now();
  const { parts, values, both: importedBoth } = materializeImport(
    cardId,
    { front, back, hint: hint || undefined, extras: [], both },
    now
  );
  const tpl = C.templates.find((t) => t.id === deck.template);
  const useBoth = both ?? importedBoth ?? tpl?.both === true;
  const owned = parts.map((p) => ({ ...p, card: cardId, template: '' }));
  await saveCard(deckId, cardId, deck.template, values, useBoth, owned);
}

export function cardsHubHandlers(): HubHandlerMap {
  return {
    deck: {
      add: async (cmd): Promise<HubApplyResult> => {
        if (conflict(cmd)) return { ok: false, conflict: true, err: 'conflict' };
        const eid = cmd.eid!;
        const existing = rowDeck(eid);
        if (existing && !buriedRow(existing)) return { ok: true, eid };
        if (existing && buriedRow(existing)) return { ok: false, err: 'missing deck' };
        const name = strField(cmd, 'name') || 'Deck';
        const folder = strField(cmd, 'folder');
        const data = hubSnapshot();
        if (folder && !data.folders.some((f) => f.id === folder && !buriedRow(f))) {
          return { ok: false, err: 'missing folder' };
        }
        await hubCommit(putDeck(data, folder, name, eid, Date.now()));
        return { ok: true, eid };
      },
      edit: async (cmd): Promise<HubApplyResult> => {
        if (conflict(cmd)) return { ok: false, conflict: true, err: 'conflict' };
        const id = cmd.eid!;
        const deck = rowDeck(id);
        if (!deck || buriedRow(deck)) return { ok: false, err: 'missing deck' };
        const name = strField(cmd, 'name');
        if (name.trim()) await hubCommit(rename(hubSnapshot(), id, name, Date.now()));
        return { ok: true, eid: id };
      },
      remove: async (cmd): Promise<HubApplyResult> => {
        if (conflict(cmd)) return { ok: false, conflict: true, err: 'conflict' };
        const id = cmd.eid!;
        const deck = rowDeck(id);
        if (!deck || buriedRow(deck)) return { ok: true, eid: id };
        await hubCommit(removeItems(hubSnapshot(), [], [id]));
        return { ok: true, eid: id };
      },
    },
    card: {
      add: async (cmd): Promise<HubApplyResult> => {
        if (conflict(cmd)) return { ok: false, conflict: true, err: 'conflict' };
        const eid = cmd.eid!;
        const deckId = strField(cmd, 'deck');
        if (!deckId) return { ok: false, err: 'missing deck' };
        const existing = rowCard(eid);
        if (existing && !buriedRow(existing)) return { ok: true, eid };
        if (existing && buriedRow(existing)) await restoreDeletedCards([eid]);
        const front = strField(cmd, 'front');
        const back = strField(cmd, 'back');
        const hint = strField(cmd, 'hint');
        const both = boolField(cmd, 'both');
        try {
          await upsertTextCard(deckId, eid, front, back, hint, both);
        } catch (e) {
          return { ok: false, err: (e as Error).message || 'add failed' };
        }
        return { ok: true, eid };
      },
      edit: async (cmd): Promise<HubApplyResult> => {
        if (conflict(cmd)) return { ok: false, conflict: true, err: 'conflict' };
        const id = cmd.eid!;
        const card = rowCard(id);
        if (!card || buriedRow(card)) return { ok: false, err: 'missing card' };
        const front = strField(cmd, 'front') || card.front;
        const back = strField(cmd, 'back') || card.back;
        const hint = strField(cmd, 'hint');
        const both = boolField(cmd, 'both');
        try {
          await upsertTextCard(card.deck, id, front, back, hint, both ?? card.both);
        } catch (e) {
          return { ok: false, err: (e as Error).message || 'edit failed' };
        }
        return { ok: true, eid: id };
      },
      remove: async (cmd): Promise<HubApplyResult> => {
        if (conflict(cmd)) return { ok: false, conflict: true, err: 'conflict' };
        const id = cmd.eid!;
        const card = rowCard(id);
        if (!card || buriedRow(card)) return { ok: true, eid: id };
        await deleteCards([id]);
        return { ok: true, eid: id };
      },
      restore: async (cmd): Promise<HubApplyResult> => {
        const id = cmd.eid!;
        const card = rowCard(id);
        if (card && !buriedRow(card)) return { ok: true, eid: id };
        if (!card) return { ok: false, err: 'missing card' };
        await restoreDeletedCards([id]);
        return { ok: true, eid: id };
      },
    },
  };
}