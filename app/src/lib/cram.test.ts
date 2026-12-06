import { describe, expect, it } from 'vitest';
import { cramNext } from './cram';

describe('cram', () => {
  const a = { card: 'a', side: 'f' as const };
  const b = { card: 'b', side: 'f' as const };

  it('sends Again to the back and drops Good', () => {
    expect(cramNext([a, b], 'again')).toEqual([b, a]);
    expect(cramNext([a, b], 'good')).toEqual([b]);
  });
});
