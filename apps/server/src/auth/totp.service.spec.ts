import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateSecret, generateSync } from 'otplib';
import { checkTotpCode, TotpService } from './totp.service.js';

describe('TotpService.verifyToken', () => {
  const secret = generateSecret();
  const decrypt = vi.fn();
  let service: TotpService;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T12:00:10Z') });
    decrypt.mockReset().mockReturnValue(secret);
    service = new TotpService({ decrypt } as never, {} as never);
  });
  afterEach(() => vi.useRealTimers());

  it('accepts a code once, and then the next one', () => {
    const code = generateSync({ secret });
    expect(service.verifyToken('encrypted', code)).toBe(true);
    expect(service.verifyToken('encrypted', code)).toBe(false);
    vi.advanceTimersByTime(30_000);
    expect(service.verifyToken('encrypted', generateSync({ secret }))).toBe(true);
  });

  it('does not accept the code that turned it on for signing in', async () => {
    const encrypt = vi.fn().mockReturnValue('encrypted');
    service = new TotpService(
      { decrypt, encrypt } as never,
      { updateTotpSecret: vi.fn() } as never,
    );
    const code = generateSync({ secret });
    const check = checkTotpCode(secret, code);
    if (!check.valid) throw new Error('The code should be valid');
    await service.enableTotp('user-1', secret, check.timeStep);
    expect(service.verifyToken('encrypted', code)).toBe(false);
    vi.advanceTimersByTime(30_000);
    expect(service.verifyToken('encrypted', generateSync({ secret }))).toBe(true);
  });

  it('does not count a code as used for another secret', () => {
    const code = generateSync({ secret });
    expect(service.verifyToken('encrypted', code)).toBe(true);
    expect(service.verifyToken('encrypted again', code)).toBe(true);
  });

  it('refuses codes, but does not fail, when the clock was set back', () => {
    expect(service.verifyToken('encrypted', generateSync({ secret }))).toBe(true);
    vi.setSystemTime(new Date('2027-01-02T11:00:00Z'));
    expect(service.verifyToken('encrypted', generateSync({ secret }))).toBe(false);
  });

  it.each([undefined, null, 123456, '', 'abcdef', '12345', ['123456']])(
    'refuses %j without an error',
    (code) => {
      expect(service.verifyToken('encrypted', code)).toBe(false);
      expect(checkTotpCode('not a secret!', code)).toEqual({ valid: false });
    },
  );

  it('still reports a secret that cannot be decrypted', () => {
    decrypt.mockImplementation(() => {
      throw new Error('wrong key');
    });
    expect(() => service.verifyToken('encrypted', '123456')).toThrow('wrong key');
  });
});
