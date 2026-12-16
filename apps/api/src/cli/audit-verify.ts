import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadLocalEnvFile } from '../config/load-env-file';
import { AuditChainService } from '../modules/audit/audit-chain.service';

/**
 * Verifies the whole audit hash chain, recomputing every hash in Node.
 *
 *   node dist/cli/audit-verify.js                       # check the chain
 *   node dist/cli/audit-verify.js --anchor 1204:<hash>  # also check an anchor from an email
 *
 * Exit code 0 when valid, 2 when the chain or the anchor does not match.
 */
async function main(): Promise<void> {
  loadLocalEnvFile();
  process.env.JOBS_WORKERS = 'false';
  const args = process.argv.slice(2);
  const anchorArg = args[args.indexOf('--anchor') + 1];
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const chain = app.get(AuditChainService);
    const report = await chain.verify();
    console.log(JSON.stringify(report, null, 2));
    let ok = report.ok;
    if (args.includes('--anchor')) {
      const [seq, hash] = (anchorArg ?? '').split(':');
      const matches = !!seq && !!hash && (await chain.matchesAnchor(Number(seq), hash));
      console.log(matches ? `Anchor ${seq} matches.` : `Anchor ${seq} does NOT match.`);
      ok = ok && matches;
    }
    process.exitCode = ok ? 0 : 2;
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
