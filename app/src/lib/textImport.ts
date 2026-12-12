import type { Card, Part, Side } from './cards';
import { newId } from './cards';
import { defaultPart } from './layout';

/** One card read from AI or export text. */
export interface ParsedCard {
  front: string;
  back: string;
  hint?: string;
  both?: boolean;
  /** Extra named fields (e.g. reading) become stacked text parts on the back. */
  extras: { name: string; value: string }[];
}

export interface ParseIssue {
  line: number;
  text: string;
  reason: string;
}

export interface ParseResult {
  cards: ParsedCard[];
  issues: ParseIssue[];
}

const FIELD = /^(?:[-*•]\s*)?(?:\d+[.)]\s*)?(?:\*\*)?([A-Za-z][\w\s-]*)(?:\*\*)?\s*:\s*(.*)$/;

const FRONT = new Set(['q', 'question', 'front', 'prompt']);
const BACK = new Set(['a', 'answer', 'back']);
const META = new Set(['deck', 'template', 'topic', 'notes', 'tags']);

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function stripOuterFence(text: string): string {
  const t = text.trim();
  const m = t.match(/^```(?:\w+)?\s*\n([\s\S]*?)\n```\s*$/);
  return m ? m[1] : t;
}

const NEW_CARD =
  /^\s*(?:[-*•]\s*)?(?:\d+[.)]\s*)?(?:\*\*)?(?:Q|Question|Front|Prompt)(?:\*\*)?\s*:/i;

function isNewCardLine(line: string): boolean {
  return NEW_CARD.test(line);
}

function splitBlocks(text: string): { body: string; startLine: number }[] {
  const lines = text.split('\n');
  const blocks: { body: string; startLine: number }[] = [];
  let start = 0;
  let buf: string[] = [];
  let sawCard = false;

  function flush(endLine: number) {
    if (!buf.some((l) => l.trim())) return;
    blocks.push({ body: buf.join('\n').trim(), startLine: start + 1 });
    buf = [];
    start = endLine;
    sawCard = false;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*---\s*$/.test(line)) {
      flush(i + 1);
      continue;
    }
    if (isNewCardLine(line) && sawCard && buf.length) {
      flush(i);
    }
    if (buf.length === 0 && line.trim()) start = i;
    if (isNewCardLine(line)) sawCard = true;
    buf.push(line);
  }
  flush(lines.length);
  return blocks;
}

function fieldKey(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  if (FRONT.has(key)) return 'front';
  if (BACK.has(key)) return 'back';
  if (key === 'hint') return 'hint';
  if (key === 'both' || key === 'both-ways' || key === 'both ways') return 'both';
  if (META.has(key) || key.startsWith('#')) return 'meta';
  return key;
}

function parseBoth(value: string): boolean | undefined {
  const v = value.trim().toLowerCase();
  if (!v) return undefined;
  if (['yes', 'y', 'true', 'on', '1'].includes(v)) return true;
  if (['no', 'n', 'false', 'off', '0'].includes(v)) return false;
  return undefined;
}

function parseBlock(body: string, startLine: number, issues: ParseIssue[]): ParsedCard | null {
  const lines = body.split('\n');
  const fields = new Map<string, string[]>();
  let current: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*#/.test(line)) continue;
    const m = line.match(FIELD);
    if (m && (line.trim() === m[0].trim() || !/^\s/.test(line))) {
      const key = fieldKey(m[1]);
      if (!key) continue;
      if (key === 'meta') {
        current = null;
        continue;
      }
      current = key;
      const first = m[2] ?? '';
      fields.set(key, first ? [first] : ['']);
      continue;
    }
    if (current) {
      const list = fields.get(current)!;
      list[list.length - 1] += (list[list.length - 1] ? '\n' : '') + line;
    }
  }
  const front = (fields.get('front')?.[0] ?? '').trim();
  const back = (fields.get('back')?.[0] ?? '').trim();
  if (!front && !back) {
    const preview = body.split('\n')[0]?.trim().slice(0, 80) || '(empty)';
    issues.push({ line: startLine, text: preview, reason: 'Need at least Q: or A: (also Front: / Back:).' });
    return null;
  }
  const hint = fields.get('hint')?.[0]?.trim();
  const both = parseBoth(fields.get('both')?.[0] ?? '');
  const extras: ParsedCard['extras'] = [];
  for (const [key, vals] of fields) {
    if (['front', 'back', 'hint', 'both'].includes(key)) continue;
    const value = (vals[0] ?? '').trim();
    if (value) extras.push({ name: key.replace(/\b\w/g, (c) => c.toUpperCase()), value });
  }
  return { front, back, hint: hint || undefined, both, extras };
}

/** Parse AI or export text into cards. Forgiving of fences, bullets, and commentary metadata. */
export function parseImportText(text: string): ParseResult {
  const issues: ParseIssue[] = [];
  const cleaned = stripOuterFence(normalizeNewlines(text));
  if (!cleaned.trim()) return { cards: [], issues: [] };
  const cards: ParsedCard[] = [];
  for (const block of splitBlocks(cleaned)) {
    const card = parseBlock(block.body, block.startLine, issues);
    if (card && (card.front || card.back)) cards.push(card);
  }
  return { cards, issues };
}

export function normalizeFront(front: string): string {
  return front.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isDuplicateFront(front: string, existing: Card[]): boolean {
  const needle = normalizeFront(front);
  if (!needle) return false;
  return existing.some((c) => normalizeFront(c.front) === needle);
}

function hasCloze(text: string): boolean {
  return /\{\{c\d+::/.test(text) || /\[\[[^\]]+\]\]/.test(text);
}

/** Map Anki-style cloze to Fuwa [[blank]] syntax used at study time. */
export function normalizeClozeText(text: string): string {
  return text.replace(/\{\{c\d+::([^}]+)\}\}/gi, '[[$1]]');
}

function partKind(text: string, fallback: 'text' | 'hint'): Part['kind'] {
  if (fallback === 'hint') return 'hint';
  return hasCloze(text) ? 'cloze' : 'text';
}

/** Build card-owned stacked parts for an imported card (format 7, no custom canvas). */
export function materializeImport(
  cardId: string,
  parsed: ParsedCard,
  now: number
): { parts: Part[]; values: Record<string, string>; both: boolean } {
  const parts: Part[] = [];
  const values: Record<string, string> = {};
  const add = (side: Side, name: string, kind: Part['kind'], text: string, indexOnSide: number) => {
    const part = defaultPart({ card: cardId }, name, kind, side, now, indexOnSide);
    parts.push(part);
    values[part.id] = normalizeClozeText(text).trim().slice(0, 4000);
  };
  let fi = 0;
  let bi = 0;
  if (parsed.front) add('f', 'Front', partKind(parsed.front, 'text'), parsed.front, fi++);
  if (parsed.hint) add('f', 'Hint', 'hint', parsed.hint, fi++);
  if (parsed.back) add('b', 'Back', partKind(parsed.back, 'text'), parsed.back, bi++);
  for (const extra of parsed.extras) {
    add('b', extra.name.slice(0, 40), partKind(extra.value, 'text'), extra.value, bi++);
  }
  return { parts, values, both: parsed.both === true };
}

export function serializeCard(card: Card, hintValue?: string): string {
  const lines: string[] = [];
  if (card.front) lines.push(`Q: ${card.front}`);
  if (card.back) lines.push(`A: ${card.back}`);
  const hint = hintValue?.trim();
  if (hint) lines.push(`Hint: ${hint}`);
  return lines.join('\n');
}

/** Export cards in the same text format used for AI import. */
export function serializeCards(cards: Card[], allParts: Part[]): string {
  const sorted = [...cards].sort((a, b) => a.mod - b.mod || a.id.localeCompare(b.id));
  return sorted
    .map((card) => {
      const owned = allParts.filter((p) => p.card === card.id);
      const hintPart = owned.find((p) => p.kind === 'hint');
      const hint = hintPart ? card.values[hintPart.id] : '';
      return serializeCard(card, hint);
    })
    .filter((block) => block.trim())
    .join('\n\n---\n\n');
}

export function aiImportPrompt(opts: { deckName?: string; count?: number }): string {
  const n = opts.count && opts.count > 0 ? ` Make about ${opts.count} cards.` : '';
  const deck = opts.deckName ? ` for a deck named “${opts.deckName}”` : '';
  return [
    `You are helping create flashcards${deck} for Fuwa Cards. Output ONLY cards in the format below (plain text, no markdown wrapping the whole reply).${n}`,
    '',
    'Rules:',
    '- One card per block. Separate cards with a line containing only --- or a blank line between blocks.',
    '- Each card uses Q: and A: (you may use Front: / Back: instead). Answers may span multiple lines until the next label.',
    '- Optional Hint: on its own line. Optional Both: yes when the card should study both directions.',
    '- Optional extra fields as Name: value (e.g. Reading: ねこ) — they appear on the back.',
    '- Cloze deletions: {{c1::hidden text}} inside Q: or A:',
    '- Do not add pictures, audio, or commentary after the cards.',
    '',
    'Example:',
    '',
    'Q: 猫',
    'A: cat',
    'Reading: ねこ',
    'Hint: animal',
    '',
    '---',
    '',
    'Q: The capital of {{c1::Japan}} is {{c2::Tokyo}}.',
    'A: Tokyo is the capital.',
    '',
    'Topic / notes: <paste your notes here>'
  ].join('\n');
}

export function newImportId(): string {
  return newId();
}