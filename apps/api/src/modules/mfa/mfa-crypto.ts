import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
} from 'node:crypto';

/**
 * Key handling for two-step verification.
 *
 * One 32-byte master key (MFA_ENCRYPTION_KEY, base64) is split with HKDF into:
 *  - an AES-256-GCM key for TOTP secrets (the user id is bound as associated data, so a
 *    ciphertext copied to another user's row does not decrypt);
 *  - an HMAC key for recovery-code hashes (a database leak alone cannot brute-force them).
 *
 * Ciphertext format: `v1:<iv>:<tag>:<ciphertext>`, base64url. The version allows key rotation.
 */
export class MfaCrypto {
  private readonly encKey: Buffer;
  private readonly hmacKey: Buffer;

  constructor(masterKeyBase64: string) {
    const master = Buffer.from(masterKeyBase64, 'base64');
    if (master.length !== 32)
      throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes, base64-encoded');
    this.encKey = Buffer.from(
      hkdfSync('sha256', master, Buffer.alloc(0), 'efp:mfa:totp-secret:v1', 32),
    );
    this.hmacKey = Buffer.from(
      hkdfSync('sha256', master, Buffer.alloc(0), 'efp:mfa:recovery-code:v1', 32),
    );
  }

  encryptSecret(secret: string, userId: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encKey, iv);
    cipher.setAAD(Buffer.from(userId));
    const ct = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return ['v1', iv, cipher.getAuthTag(), ct]
      .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
      .join(':');
  }

  decryptSecret(stored: string, userId: string): string {
    const [version, iv, tag, ct] = stored.split(':');
    if (version !== 'v1' || !iv || !tag || !ct) throw new Error('Unsupported MFA secret format');
    const decipher = createDecipheriv('aes-256-gcm', this.encKey, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ct, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** Keyed one-way hash of a recovery code, bound to its user. */
  hashRecoveryCode(code: string, userId: string): string {
    return createHmac('sha256', this.hmacKey)
      .update(`${userId}:${normalizeRecoveryCode(code)}`)
      .digest('hex');
  }
}

/** No 0/O, 1/I/L: codes are typed by hand from paper. 31 symbols, about 49.5 bits per code. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    return `${chars.slice(0, 5)}-${chars.slice(5)}`;
  });
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase();
}

export const isTotpCode = (code: string) => /^\d{6}$/.test(code);
