import type { Card, Part, Side, Template } from './cards';

export type Kind = Part['kind'];

/** One Basic template per deck. Ids come from the deck id so two devices migrate the same save to the same rows. */
export function basicTemplate(deckId: string, now: number): { template: Template; parts: Part[] } {
  const id = `${deckId}:basic`;
  const part = (side: Side, name: string): Part => ({
    id: `${id}:${side}`,
    template: id,
    name,
    kind: 'text',
    side,
    x: 8,
    y: 30,
    w: 84,
    h: 40,
    mod: now
  });
  return {
    template: { id, name: 'Basic', mod: now },
    parts: [part('f', 'Front'), part('b', 'Back')]
  };
}

export function textOf(parts: Part[], template: string, values: Record<string, string>, side: Side): string {
  return parts
    .filter((p) => p.template === template && p.side === side && p.kind === 'text')
    .map((p) => (values[p.id] || '').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 4000);
}

export function stamp(card: Card, parts: Part[]): Card {
  return {
    ...card,
    front: textOf(parts, card.template, card.values, 'f'),
    back: textOf(parts, card.template, card.values, 'b')
  };
}

/** Point a card at another template. A part keeps its text when the name matches. */
export function retarget(card: Card, parts: Part[], templateId: string, now: number): Card {
  const from = parts.filter((p) => p.template === card.template);
  const byName = new Map(from.map((p) => [p.name.toLowerCase(), card.values[p.id] || '']));
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.template !== templateId || part.kind !== 'text') continue;
    values[part.id] = byName.get(part.name.toLowerCase()) || '';
  }
  return stamp({ ...card, template: templateId, values, mod: now }, parts);
}
