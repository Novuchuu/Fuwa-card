import type { Card, Part, Side, Template } from './cards';
import { clonePartsForCard, partsForCard, remapValues, templateParts } from './layout';

export type Kind = Part['kind'];

const TEXT_KINDS = new Set<Part['kind']>(['text', 'cloze', 'hint']);

/** One Basic template per deck. Ids come from the deck id so two devices migrate the same save to the same rows. */
export function basicTemplate(deckId: string, now: number): { template: Template; parts: Part[] } {
  const id = `${deckId}:basic`;
  const part = (side: Side, name: string): Part => ({
    id: `${id}:${side}`,
    template: id,
    card: '',
    name,
    kind: 'text',
    side,
    x: 8,
    y: 30,
    w: 84,
    h: 40,
    z: 0,
    align: 'center',
    scale: 1,
    mod: now
  });
  return {
    template: { id, name: 'Basic', both: false, mod: now },
    parts: [part('f', 'Front'), part('b', 'Back')]
  };
}

export function textOf(card: Card, parts: Part[], side: Side): string {
  return partsForCard(card, parts)
    .filter((p) => p.side === side && TEXT_KINDS.has(p.kind))
    .map((p) => (card.values[p.id] || '').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 4000);
}

export function stamp(card: Card, parts: Part[]): Card {
  return {
    ...card,
    front: textOf(card, parts, 'f'),
    back: textOf(card, parts, 'b')
  };
}

/** Point a card at another template. A part keeps its text when the name matches. Layout is copied onto the card. */
export function retarget(card: Card, parts: Part[], templateId: string, now: number): { card: Card; parts: Part[] } {
  const from = partsForCard(card, parts);
  const byName = new Map(from.map((p) => [p.name.toLowerCase(), card.values[p.id] || '']));
  const source = templateParts(templateId, parts);
  const cloned = clonePartsForCard(source, card.id, now);
  const idMap = new Map(source.map((p, i) => [p.id, cloned[i]?.id ?? '']));
  const values = remapValues(card.values, idMap);
  for (const part of cloned) {
    if (!TEXT_KINDS.has(part.kind)) continue;
    const kept = byName.get(part.name.toLowerCase());
    if (kept != null) values[part.id] = kept;
    else if (values[part.id] == null) values[part.id] = '';
  }
  const next = stamp({ ...card, template: templateId, values, mod: now }, [...parts.filter((p) => p.card !== card.id), ...cloned]);
  return { card: next, parts: cloned };
}
