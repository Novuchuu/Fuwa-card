import { buriedRow } from './stamp';
import type { Card, Part, Side, Template } from './cards';
import { newId } from './cards';

export const SNAP = 4;
export const GUIDES = [0, 25, 50, 75, 100];

export function snapPct(value: number, others: number[] = GUIDES): number {
  let best = value;
  let dist = SNAP + 1;
  for (const g of others) {
    const d = Math.abs(value - g);
    if (d <= SNAP && d < dist) {
      dist = d;
      best = g;
    }
  }
  return Math.round(best * 10) / 10;
}

/** Parts that belong to a card draft or saved card. */
export function ownedParts(cardId: string, parts: Part[]): Part[] {
  return parts.filter((p) => p.card === cardId && !buriedRow(p));
}

/** Legacy deck template parts (no per-card owner). */
export function templateParts(templateId: string, parts: Part[]): Part[] {
  if (!templateId) return [];
  return parts.filter((p) => p.template === templateId && !p.card && !buriedRow(p));
}

/** Study and preview: card layout first, else legacy shared template, else none. */
export function partsForCard(card: Card, parts: Part[]): Part[] {
  const owned = ownedParts(card.id, parts);
  if (owned.length) return sortLayers(owned);
  return sortLayers(templateParts(card.template, parts));
}

export function sortLayers(parts: Part[]): Part[] {
  return [...parts].sort((a, b) => a.z - b.z || a.mod - b.mod || a.id.localeCompare(b.id));
}

/** True when the card has its own placed parts (format 7 maker). */
export function hasOwnLayout(cardId: string, parts: Part[]): boolean {
  return ownedParts(cardId, parts).length > 0;
}

export function clonePartsForCard(source: Part[], cardId: string, now: number): Part[] {
  return source.map((p) => ({
    ...p,
    id: newId(),
    card: cardId,
    template: '',
    mod: now
  }));
}

export function clonePartsForTemplate(source: Part[], templateId: string, now: number): Part[] {
  return source.map((p) => ({
    ...p,
    id: newId(),
    card: '',
    template: templateId,
    mod: now
  }));
}

export function defaultPart(
  cardOrTemplate: { card?: string; template?: string },
  name: string,
  kind: Part['kind'],
  side: Side,
  now: number,
  index = 0
): Part {
  const y = 8 + index * 22;
  return {
    id: newId(),
    template: cardOrTemplate.template ?? '',
    card: cardOrTemplate.card ?? '',
    name,
    kind,
    side,
    x: 8,
    y: Math.min(72, y),
    w: 84,
    h: kind === 'line' ? 4 : 18,
    z: index,
    align: 'center',
    scale: 1,
    mod: now
  };
}

export function remapValues(values: Record<string, string>, map: Map<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    out[map.get(key) ?? key] = value;
  }
  return out;
}

export function draftFromDeckTemplate(
  cardId: string,
  deckTemplateId: string,
  templates: Template[],
  parts: Part[],
  now: number
): { parts: Part[]; both: boolean; templateId: string; values: Record<string, string> } | null {
  const template = templates.find((t) => t.id === deckTemplateId);
  if (!template) return null;
  return applyTemplatePick(cardId, template, parts, now);
}

export function applyTemplatePick(
  cardId: string,
  template: Template,
  parts: Part[],
  now: number
): { parts: Part[]; both: boolean; templateId: string; values: Record<string, string> } {
  const source = templateParts(template.id, parts);
  const cloned = clonePartsForCard(source, cardId, now);
  const values: Record<string, string> = {};
  for (const part of cloned) {
    if (part.kind === 'text' || part.kind === 'cloze' || part.kind === 'hint') values[part.id] = '';
  }
  return { parts: cloned, both: template.both === true, templateId: template.id, values };
}