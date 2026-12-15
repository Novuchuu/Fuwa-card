import { parseCards, type CardsData } from './cards';
import { buriedRow } from './stamp';

/** The biggest backup file we accept (same ballpark as fuwa_core::backup). */
export const BACKUP_MAX = 50_000_000;

export interface Found {
  data: CardsData;
  decks: number;
  cards: number;
}

function counts(data: CardsData): { decks: number; cards: number } {
  return {
    decks: data.decks.filter((d) => !buriedRow(d)).length,
    cards: data.cards.filter((c) => !buriedRow(c)).length
  };
}

/** Read a Fuwa Cards backup or saved JSON. Null when it isn't usable cards data. */
export function readBackup(text: string): Found | null {
  if (text.length > BACKUP_MAX) return null;
  try {
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== 'object') return null;
    const body = raw as Record<string, unknown>;
    if (body.app != null && body.app !== 'fuwa-cards') return null;
    const payload =
      typeof body.data === 'string'
        ? body.data
        : JSON.stringify(body.data ?? body);
    const data = parseCards(payload);
    const { decks, cards } = counts(data);
    if (!decks && !cards) return null;
    return { data, decks, cards };
  } catch {
    return null;
  }
}