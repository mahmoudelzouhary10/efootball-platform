// Test fixture only: finalizes fixture results through the API's internal finalization
// interface (ResultsService), exactly as P05's confirmed results will. There is no HTTP route
// that writes a result; this runs in a separate process against the e2e database, with job
// workers off, and the running e2e API's workers apply the advancement jobs.
// Runs with cwd = apps/api. Input: a JSON array on stdin.
const path = require('node:path');
const apiRequire = require('node:module').createRequire(path.join(process.cwd(), 'package.json'));
apiRequire('reflect-metadata');
const { NestFactory } = apiRequire('@nestjs/core');
const { AppModule } = apiRequire('./dist/app.module.js');
const { ResultsService } = apiRequire('./dist/modules/competitions/results.service.js');

async function main() {
  const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const results = app.get(ResultsService);
    for (const r of input) {
      await results.finalize({
        fixtureId: r.fixtureId,
        outcome: r.outcome ?? (r.home > r.away ? 'home' : r.home < r.away ? 'away' : 'draw'),
        homeScore: r.home,
        awayScore: r.away,
        homeGameGoals: r.homeGoals ?? null,
        awayGameGoals: r.awayGoals ?? null,
        source: r.source ?? 'mutual_confirmation',
        sourceRef: `e2e-${r.fixtureId}`,
        finalizedBy: null,
      });
    }
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
