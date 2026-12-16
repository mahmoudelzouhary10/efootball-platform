import { describe, expect, it } from 'vitest';
import { loadConfig } from './env';

const PROD_KEY = Buffer.alloc(32, 7).toString('base64');

/** A public deployment's URLs (used with NODE_ENV=production). */
const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379/0',
  WEB_ORIGIN: 'https://play.example.com/',
  APP_PUBLIC_URL: 'https://play.example.com',
  NODE_ENV: 'production',
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  COOKIE_SECURE: 'true',
  MAIL_TRANSPORT: 'smtp',
  SMTP_URL: 'smtp://mail.example.com:587',
};

/** A developer machine. */
const local = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379/0',
  WEB_ORIGIN: 'http://localhost:3000',
  APP_PUBLIC_URL: 'http://localhost:3000',
};

describe('loadConfig', () => {
  it('derives the allowed origin from WEB_ORIGIN', () => {
    expect(loadConfig({ ...base }).allowedOrigins).toEqual(['https://play.example.com']);
  });

  it('fails fast on a missing variable', () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it.each([
    ['insecure cookies', { COOKIE_SECURE: 'false', MAIL_TRANSPORT: 'smtp', SMTP_URL: 'smtp://x' }],
    ['the log mailer', { COOKIE_SECURE: 'true', MAIL_TRANSPORT: 'log' }],
    ['the file mailer', { COOKIE_SECURE: 'true', MAIL_TRANSPORT: 'file', MAIL_FILE: '/tmp/m' }],
  ])('refuses %s in production', (_label, extra) => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production', ...extra })).toThrow();
  });

  it('accepts a correct production configuration', () => {
    expect(() =>
      loadConfig({
        ...base,
        NODE_ENV: 'production',
        COOKIE_SECURE: 'true',
        MAIL_TRANSPORT: 'smtp',
        SMTP_URL: 'smtp://mail.example.com:587',
        MFA_ENCRYPTION_KEY: PROD_KEY,
      }),
    ).not.toThrow();
  });

  it('refuses production without a real MFA encryption key', () => {
    const prod = {
      ...base,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      MAIL_TRANSPORT: 'smtp',
      SMTP_URL: 'smtp://mail.example.com:587',
      MFA_ENCRYPTION_KEY: undefined,
    };
    expect(() => loadConfig(prod)).toThrow(/MFA_ENCRYPTION_KEY/);
    // The public development key is refused too.
    expect(() =>
      loadConfig({
        ...prod,
        MFA_ENCRYPTION_KEY: Buffer.from('efp-development-only-mfa-key-32b').toString('base64'),
      }),
    ).toThrow(/must be set in production/);
    expect(() => loadConfig({ ...prod, MFA_ENCRYPTION_KEY: 'too-short' })).toThrow(
      /32 random bytes/,
    );
  });

  it('uses a marked fallback key in development only', () => {
    const cfg = loadConfig({ ...local });
    expect(cfg.mfaKeyIsDevFallback).toBe(true);
    expect(loadConfig({ ...local, MFA_ENCRYPTION_KEY: PROD_KEY }).mfaKeyIsDevFallback).toBe(false);
  });

  it.each(['development', 'test', undefined])(
    'refuses NODE_ENV=%s on a public address (a deployment that forgot NODE_ENV)',
    (env) => {
      expect(() =>
        loadConfig({ ...local, NODE_ENV: env, APP_PUBLIC_URL: 'https://play.example.com' }),
      ).toThrow(/only allowed on this machine/);
      expect(() =>
        loadConfig({ ...local, NODE_ENV: env, WEB_ORIGIN: 'https://10.0.0.5' }),
      ).toThrow();
    },
  );

  it.each(['http://localhost:3000', 'http://127.0.0.1:3000', 'http://web:3000', 'http://app.test'])(
    'allows development on a local address (%s)',
    (url) => {
      expect(() => loadConfig({ ...local, APP_PUBLIC_URL: url, WEB_ORIGIN: url })).not.toThrow();
    },
  );
});
