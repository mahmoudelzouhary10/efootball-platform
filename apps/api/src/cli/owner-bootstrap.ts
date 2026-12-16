import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadLocalEnvFile } from '../config/load-env-file';
import { OwnerRecoveryService } from '../modules/governance/owner-recovery.service';

/**
 * Makes an existing, email-verified account the platform owner and prints the sealed
 * break-glass recovery token. Run once, on the server:
 *
 *   node dist/cli/owner-bootstrap.js <username>
 *
 * There is deliberately no HTTP route that can create an owner. Refuses when an owner exists.
 * See docs/operations/owner-recovery.md.
 */
async function main(): Promise<void> {
  loadLocalEnvFile();
  process.env.JOBS_WORKERS = 'false';
  const [username] = process.argv.slice(2);
  if (!username) {
    console.error('Usage: owner-bootstrap <username>');
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const { token } = await app.get(OwnerRecoveryService).bootstrap(username);
    process.stdout.write(
      [
        `${username} is now the platform owner.`,
        '',
        'EMERGENCY RECOVERY TOKEN (shown once, never stored in readable form):',
        '',
        `  ${token}`,
        '',
        'Write it down or print it and keep it offline, away from this server.',
        'It is needed, with server access, if you ever lose your authenticator and recovery codes.',
        'Next: sign in and turn on two-step verification before using the admin area.',
        '',
      ].join('\n'),
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
