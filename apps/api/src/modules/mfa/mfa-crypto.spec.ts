import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateRecoveryCodes, MfaCrypto, normalizeRecoveryCode } from './mfa-crypto';

const key = randomBytes(32).toString('base64');

describe('MfaCrypto', () => {
  it('round-trips a secret for the same user', () => {
    const c = new MfaCrypto(key);
    const stored = c.encryptSecret('JBSWY3DPEHPK3PXP', 'user-1');
    expect(stored).toMatch(/^v1:/);
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
    expect(c.decryptSecret(stored, 'user-1')).toBe('JBSWY3DPEHPK3PXP');
  });

  it('refuses a ciphertext moved to another user, or tampered with', () => {
    const c = new MfaCrypto(key);
    const stored = c.encryptSecret('JBSWY3DPEHPK3PXP', 'user-1');
    expect(() => c.decryptSecret(stored, 'user-2')).toThrow();
    const parts = stored.split(':');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => c.decryptSecret(parts.join(':'), 'user-1')).toThrow();
  });

  it('refuses another key', () => {
    const stored = new MfaCrypto(key).encryptSecret('S', 'u');
    expect(() =>
      new MfaCrypto(randomBytes(32).toString('base64')).decryptSecret(stored, 'u'),
    ).toThrow();
  });

  it('requires a 32-byte key', () => {
    expect(() => new MfaCrypto(randomBytes(16).toString('base64'))).toThrow(/32 bytes/);
  });

  it('hashes recovery codes one-way, per user, ignoring case and dashes', () => {
    const c = new MfaCrypto(key);
    const h = c.hashRecoveryCode('ABCDE-FGHJK', 'u1');
    expect(c.hashRecoveryCode('abcdefghjk', 'u1')).toBe(h);
    expect(c.hashRecoveryCode('ABCDE-FGHJK', 'u2')).not.toBe(h);
    expect(h).not.toContain('ABCDE');
  });

  it('generates 10 distinct, unambiguous codes', () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) {
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
      expect(normalizeRecoveryCode(code)).toHaveLength(10);
    }
  });
});
