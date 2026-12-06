import type { FaceRef } from './schedule';

/** Practice order. Again comes back at the end. Good leaves. Nothing here is a review. */
export function cramNext(queue: FaceRef[], rating: 'again' | 'good'): FaceRef[] {
  const [head, ...rest] = queue;
  if (!head) return [];
  return rating === 'again' ? [...rest, head] : rest;
}
