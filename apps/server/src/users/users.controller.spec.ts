import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import type { UsersService } from './users.service.js';

describe('UsersController password', () => {
  const req = { user: { sub: 'user-1', sessionId: 'session-1' } } as never;
  const updatePassword = vi.fn();
  const controller = new UsersController({ updatePassword } as unknown as UsersService);

  beforeEach(() => vi.clearAllMocks());

  it.each(['x'.repeat(8), 'x'.repeat(128)])('accepts %s', async (newPassword) => {
    await controller.changePassword(req, { currentPassword: 'old', newPassword });
    expect(updatePassword).toHaveBeenCalledWith('user-1', 'old', newPassword, 'session-1');
  });

  // The sign-in form does not accept these, so the user could not sign in any more.
  it.each(['', 'x'.repeat(7), 'x'.repeat(129), 12345678, undefined])(
    'refuses %j',
    async (newPassword) => {
      const error = await controller
        .changePassword(req, { currentPassword: 'old', newPassword })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        code: 'PASSWORD_LENGTH',
      });
      expect(updatePassword).not.toHaveBeenCalled();
    },
  );

  it('refuses a request without a body', async () => {
    await expect(controller.changePassword(req)).rejects.toThrow(BadRequestException);
  });
});

describe('UsersController settings', () => {
  const req = { user: { sub: 'user-1' } } as never;
  const updateUserSettings = vi.fn();
  const controller = new UsersController({ updateUserSettings } as unknown as UsersService);

  beforeEach(() => vi.clearAllMocks());

  it('passes only known settings on', async () => {
    await controller.updateSettings(req, { language: 'fr', dateFormat: 'locale', role: 'ADMIN' });
    expect(updateUserSettings).toHaveBeenCalledWith('user-1', {
      language: 'fr',
      dateFormat: 'locale',
    });
  });

  it.each([
    ['an unknown language', { language: 'tlh' }],
    ['an unknown date format', { dateFormat: 'D-M-Y' }],
    ['an unknown time format', { timeFormat: '10h' }],
    ['no object', 'nl'],
  ])('refuses %s', async (_name, body) => {
    const error = await controller.updateSettings(req, body).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      code: 'SETTINGS_INVALID',
    });
    expect(updateUserSettings).not.toHaveBeenCalled();
  });
});
