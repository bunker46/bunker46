import { describe, expect, it } from 'vitest';
import { logSafe } from './log-safe.js';

describe('logSafe', () => {
  it('leaves ordinary text alone', () => {
    expect(logSafe('Café 日本 🔑 (v1.2)')).toBe('Café 日本 🔑 (v1.2)');
  });

  it.each(['\n', '\r', '\u001b', '\u0085', '\u2028', '\u202e'])('replaces %j', (character) => {
    expect(logSafe(`a${character}b`)).toBe('a?b');
  });

  it('limits the length', () => {
    expect(logSafe('x'.repeat(500))).toHaveLength(200);
    expect(logSafe('x'.repeat(500), 64)).toHaveLength(64);
  });
});
