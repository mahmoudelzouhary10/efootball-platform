import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadLocalEnvFile } from '../config/load-env-file';
import { RoleService } from '../modules/access/role.service';

const CLI_ROLES = ['admin', 'moderator'] as const;
type CliRole = (typeof CLI_ROLES)[number];

/**
 * Server-side role grant, for setting up staff before the web flow is in use.
 * Usage: node dist/cli/grant-role.js <username> <admin|moderator> "<reason>"
 *
 * This needs shell access to the server, the same trust level as the break-glass recovery.
 * It is audited (source "cli") and the owner is notified. Through the API, an admin
 * appointment always waits 24 hours. The owner role is created only by owner-bootstrap.
 */
async function main(): Promise<void> {
  loadLocalEnvFile();
  process.env.JOBS_WORKERS = 'false';
  const [username, role, reason] = process.argv.slice(2);
  if (!username || !CLI_ROLES.includes(role as CliRole) || !reason || reason.trim().length < 10) {
    console.error(
      `Usage: grant-role <username> <${CLI_ROLES.join('|')}> "<reason, 10+ characters>"`,
    );
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const roles = app.get(RoleService);
    await roles.grant(username, role as CliRole, null, { reason, source: 'cli' });
    console.log(`Granted ${role} to ${username}`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
