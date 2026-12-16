import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadLocalEnvFile } from '../config/load-env-file';
import { RoleService } from '../modules/access/role.service';

/**
 * Makes an existing, email-verified account the platform owner. Run once, on the server:
 *
 *   node dist/cli/owner-bootstrap.js <username>
 *
 * There is deliberately no HTTP route that can create an owner. Refuses when an owner exists.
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
    await app.get(RoleService).bootstrapOwner(username);
    console.log(`${username} is now the platform owner.`);
    console.log('Next: sign in and turn on two-step verification before using the admin area.');
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
