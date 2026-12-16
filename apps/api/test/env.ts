/** Environment for integration tests. Override DATABASE_URL / REDIS_URL in CI if needed. */
export const TEST_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://efp:efp@localhost:5432/efp_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15',
  WEB_ORIGIN: 'http://localhost:3000',
  APP_PUBLIC_URL: 'http://localhost:3000',
  TRUST_PROXY_HOPS: '1',
  COOKIE_SECURE: 'false',
  MAIL_TRANSPORT: 'log',
  HIBP_ENABLED: 'false',
  MEDIA_DIR: '/tmp/efp-test-media',
  // Everything is logged (to memory) so tests can prove secrets never reach the logs.
  LOG_LEVEL: 'debug',
  LOG_PRETTY: 'false',
  // Tests run queued jobs explicitly with harness.drainJobs().
  JOBS_WORKERS: 'false',
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 42).toString('base64'),
} as const;

export function applyTestEnv(): void {
  Object.assign(process.env, TEST_ENV);
}
