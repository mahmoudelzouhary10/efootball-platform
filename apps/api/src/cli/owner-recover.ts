import 'reflect-metadata';
import { createInterface } from 'node:readline';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadLocalEnvFile } from '../config/load-env-file';
import { OwnerRecoveryService } from '../modules/governance/owner-recovery.service';

/**
 * Break-glass recovery for the platform owner. Server shell access AND the sealed token.
 *
 *   node dist/cli/owner-recover.js <owner-username> [--set-password]
 *
 * Reads the token (and, with --set-password, a new password) from standard input, never from
 * the command line, so they do not land in shell history or the process list.
 * Resets two-step verification, signs out every session, prints a NEW token.
 * See docs/operations/owner-recovery.md.
 */
async function readLines(count: number): Promise<string[]> {
  const rl = createInterface({ input: process.stdin, terminal: false });
  const lines: string[] = [];
  for await (const line of rl) {
    lines.push(line.trim());
    if (lines.length === count) break;
  }
  rl.close();
  return lines;
}

async function main(): Promise<void> {
  loadLocalEnvFile();
  process.env.JOBS_WORKERS = 'false';
  const args = process.argv.slice(2);
  const username = args.find((a) => !a.startsWith('--'));
  const setPassword = args.includes('--set-password');
  if (!username) {
    console.error('Usage: owner-recover <owner-username> [--set-password]  (token on stdin)');
    process.exit(1);
  }
  if (process.stdin.isTTY) {
    process.stderr.write(
      setPassword ? 'Recovery token, then new password:\n' : 'Recovery token:\n',
    );
  }
  const [token, newPassword] = await readLines(setPassword ? 2 : 1);
  if (!token || (setPassword && !newPassword)) {
    console.error('Missing input on stdin.');
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const result = await app.get(OwnerRecoveryService).recover(username, token, newPassword);
    process.stdout.write(
      [
        'Recovery done: two-step verification was reset and every session was signed out.',
        result.passwordChanged ? 'The password was changed.' : 'The password was not changed.',
        'The owner was notified by email. The old token no longer works.',
        '',
        'NEW EMERGENCY RECOVERY TOKEN (shown once):',
        '',
        `  ${result.newToken}`,
        '',
        'Store it offline. Then sign in and turn on two-step verification again.',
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
