import { describe, expect, it } from 'vitest';

import { createAlertGate } from './gate';

const MIN = 60_000;

describe('alert gate', () => {
  it('lets a fault through once per quiet period', () => {
    const allow = createAlertGate({
      repeatAfterMs: 30 * MIN,
      maxPerWindow: 10,
      windowMs: 60 * MIN,
    });
    expect(allow('a', 0)).toBe(true);
    expect(allow('a', 10 * MIN)).toBe(false);
    expect(allow('b', 10 * MIN)).toBe(true);
    expect(allow('a', 31 * MIN)).toBe(true);
  });

  it('caps all alerts within a window', () => {
    const allow = createAlertGate({ repeatAfterMs: 0, maxPerWindow: 2, windowMs: 60 * MIN });
    expect(allow('a', 0)).toBe(true);
    expect(allow('b', 1)).toBe(true);
    expect(allow('c', 2)).toBe(false);
    expect(allow('c', 61 * MIN)).toBe(true);
  });
});
