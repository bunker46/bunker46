import { Injectable } from '@nestjs/common';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { EncryptionService } from '../common/crypto/encryption.service.js';
import { UsersService } from '../users/users.service.js';
import { generateRecoveryCodes } from './recovery-codes.js';
import * as QRCode from 'qrcode';

/** otplib throws on input that cannot be a code or a secret. Here that is just not valid. */
export function checkTotpCode(
  secret: unknown,
  token: unknown,
  afterTimeStep?: number,
): { valid: false } | { valid: true; timeStep: number } {
  if (typeof secret !== 'string' || typeof token !== 'string') return { valid: false };
  try {
    const result = verifySync({ secret, token, afterTimeStep });
    return result.valid && 'timeStep' in result
      ? { valid: true, timeStep: result.timeStep }
      : { valid: false };
  } catch {
    return { valid: false };
  }
}

@Injectable()
export class TotpService {
  /**
   * The time step of the last accepted code, by encrypted secret, which is different for every setup.
   * In memory, like the limit on attempts: a code is only valid for half a minute anyway.
   */
  private readonly lastTimeSteps = new Map<string, number>();

  constructor(
    private readonly encryption: EncryptionService,
    private readonly usersService: UsersService,
  ) {}

  generateSecret(): string {
    return generateSecret();
  }

  generateOtpauthUrl(secret: string, username: string): string {
    return generateURI({ issuer: 'Bunker46', label: username, secret });
  }

  async generateQrDataUrl(otpauthUrl: string): Promise<string> {
    return QRCode.toDataURL(otpauthUrl);
  }

  /** Accepts every code once, so that someone who saw it being typed cannot use it too. */
  verifyToken(encryptedSecret: string, token: unknown): boolean {
    const secret = this.encryption.decrypt(encryptedSecret);
    const result = checkTotpCode(secret, token, this.lastTimeSteps.get(encryptedSecret));
    if (!result.valid) return false;
    this.lastTimeSteps.set(encryptedSecret, result.timeStep);
    return true;
  }

  /**
   * `timeStep` is that of the code that proved that the authenticator app works. That code is used now,
   * like one for signing in. Returns the recovery codes. This is the only time they can be shown.
   */
  async enableTotp(userId: string, secret: string, timeStep: number): Promise<string[]> {
    const encryptedSecret = this.encryption.encrypt(secret);
    this.lastTimeSteps.set(encryptedSecret, timeStep);
    const { codes, hashes } = generateRecoveryCodes(userId);
    await this.usersService.updateTotpSecret(userId, encryptedSecret, hashes);
    return codes;
  }

  /** Replace the recovery codes. The old ones stop working. */
  async regenerateRecoveryCodes(userId: string): Promise<string[]> {
    const { codes, hashes } = generateRecoveryCodes(userId);
    await this.usersService.replaceRecoveryCodes(userId, hashes);
    return codes;
  }
}
