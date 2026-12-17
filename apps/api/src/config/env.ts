import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  WEB_ORIGIN: z.string().url(),
  APP_PUBLIC_URL: z.string().url(),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  COOKIE_SECURE: bool.default(false),
  MAIL_TRANSPORT: z.enum(['smtp', 'log', 'file']).default('log'),
  /** Only for MAIL_TRANSPORT=file (end-to-end tests): JSON-lines file that receives every email. */
  MAIL_FILE: z.string().optional(),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('eFootball Platform <no-reply@localhost>'),
  HIBP_ENABLED: bool.default(false),
  /** Directory for uploaded images (LocalDiskStorage). Mount a persistent volume in production. */
  MEDIA_DIR: z.string().default('var/media'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Development only: human-readable logs through pino-pretty. */
  LOG_PRETTY: bool.default(true),
  /** Run background job workers in this process (the API). Off for CLI tools and tests. */
  JOBS_WORKERS: bool.default(true),
  JOBS_SCHEMA: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/)
    .default('pgboss'),
  JOBS_POLL_SECONDS: z.coerce.number().min(0.5).max(60).default(2),
  /**
   * 32 random bytes, base64. Encrypts authenticator secrets and keys recovery-code hashes.
   * Generate: openssl rand -base64 32. Required in production. Losing it means every user
   * must set up two-step verification again (the owner through owner:recover).
   */
  MFA_ENCRYPTION_KEY: z.string().optional(),
  /** Hours between an approved two-step reset and the reset itself; the user can cancel (O-120). */
  MFA_RESET_WINDOW_HOURS: z.coerce.number().min(1).max(168).default(24),
  /** Game ID challenges (O-5): how long a challenge is valid, and its format (configurable). */
  GAME_ID_CHALLENGE_TTL_HOURS: z.coerce.number().min(1).max(168).default(48),
  GAME_ID_CHALLENGE_PREFIX: z
    .string()
    .regex(/^[A-Z0-9]{0,6}$/)
    .default('EFP'),
  GAME_ID_CHALLENGE_LENGTH: z.coerce.number().int().min(4).max(12).default(5),
  /**
   * The live in-game challenge relies on facts not yet confirmed in the game (O-18): that
   * another player can see the field the code goes in. Off until the owner confirms them.
   */
  GAME_ID_LIVE_CHALLENGE_ENABLED: bool.default(false),
});

export type AppConfig = Omit<z.infer<typeof envSchema>, 'MFA_ENCRYPTION_KEY'> & {
  /** Every origin allowed to send state-changing requests. */
  allowedOrigins: string[];
  MFA_ENCRYPTION_KEY: string;
  /** True when the development fallback key is in use (never in production). */
  mfaKeyIsDevFallback: boolean;
};

/**
 * Hosts that count as "this machine". Development and test modes are allowed only there, so a
 * deployment that forgets NODE_ENV=production cannot run with development defaults (public
 * MFA key, log mailer, insecure cookies) on a public address.
 */
const LOCAL_HOST =
  /^(localhost|127\.0\.0\.1|\[::1\]|[a-z0-9-]+\.localhost|[a-z0-9.-]+\.test|host\.docker\.internal|api|web)$/i;

export function isLocalUrl(url: string): boolean {
  return LOCAL_HOST.test(new URL(url).hostname);
}

/** Development only. Publicly known, so never accepted in production. */
const DEV_MFA_KEY = Buffer.from('efp-development-only-mfa-key-32b').toString('base64');

export const APP_CONFIG = Symbol('APP_CONFIG');

/** Parses and validates environment variables. Fails fast at boot with a readable message. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const cfg = parsed.data;
  if (cfg.NODE_ENV !== 'production') {
    const remote = [cfg.APP_PUBLIC_URL, cfg.WEB_ORIGIN].filter((u) => !isLocalUrl(u));
    if (remote.length) {
      throw new Error(
        `NODE_ENV=${cfg.NODE_ENV} is only allowed on this machine, but ${remote.join(', ')} is not local. Set NODE_ENV=production for any deployment.`,
      );
    }
  }
  // An empty value (as in .env.example) counts as unset.
  const mfaKey =
    cfg.MFA_ENCRYPTION_KEY || (cfg.NODE_ENV === 'production' ? undefined : DEV_MFA_KEY);
  if (!mfaKey || Buffer.from(mfaKey, 'base64').length !== 32) {
    throw new Error('MFA_ENCRYPTION_KEY must be 32 random bytes, base64 (openssl rand -base64 32)');
  }
  if (cfg.NODE_ENV === 'production') {
    if (mfaKey === DEV_MFA_KEY) throw new Error('MFA_ENCRYPTION_KEY must be set in production');
    if (!cfg.COOKIE_SECURE) throw new Error('COOKIE_SECURE must be true in production');
    if (cfg.MAIL_TRANSPORT !== 'smtp') throw new Error('MAIL_TRANSPORT must be smtp in production');
  }
  if (cfg.MAIL_TRANSPORT === 'file' && !cfg.MAIL_FILE) {
    throw new Error('MAIL_FILE is required when MAIL_TRANSPORT=file');
  }
  if (cfg.MAIL_TRANSPORT === 'smtp' && !cfg.SMTP_URL) {
    throw new Error('SMTP_URL is required when MAIL_TRANSPORT=smtp');
  }
  return {
    ...cfg,
    allowedOrigins: [new URL(cfg.WEB_ORIGIN).origin],
    MFA_ENCRYPTION_KEY: mfaKey,
    mfaKeyIsDevFallback: mfaKey === DEV_MFA_KEY,
  };
}
