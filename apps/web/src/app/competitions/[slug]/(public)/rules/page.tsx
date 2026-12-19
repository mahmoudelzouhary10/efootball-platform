import { History, Shuffle } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Card, Chip } from '@/components/ui';
import { entrantMap, formatSummary, stageName } from '@/lib/competition';
import { getTranslations } from '@/lib/copy';
import { getFormatter } from '@/lib/time-server';
import { getCompetition, getDraw, getEntries } from '../../data';

type Params = { params: Promise<{ slug: string }> };

export default async function RulesPage({ params }: Params) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  if (!res.ok) notFound();
  const c = res.data;
  const [t, format, draw, list] = await Promise.all([
    getTranslations('competitions.rulesPage'),
    getFormatter(),
    getDraw(slug),
    getEntries(slug),
  ]);
  const names = entrantMap(list);
  const r = c.rules.rules;
  const dt = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const f = r.format;

  const rows: [string, string][] = [
    [t('format'), formatSummary(f)],
    ...(f.type === 'round_robin' ? ([[t('legs'), String(f.legs)]] as [string, string][]) : []),
    ...(f.type === 'groups_knockout'
      ? ([
          [t('groups'), String(f.groupCount)],
          [t('groupLegs'), String(f.groupLegs)],
          [t('qualifiers'), String(f.qualifiersPerGroup)],
          [t('groupDraw'), t(`groupDrawValue.${f.groupDraw}`)],
          [t('crossover'), f.crossoverSeedOrder ? t('crossoverCustom') : t('crossoverDefault')],
        ] as [string, string][])
      : []),
    [t('capacity'), String(r.capacity)],
    [t('gamesPerEncounter'), String(r.gamesPerEncounter)],
    [t('points'), t('pointsValue', r.points)],
    [t('ranking'), t('rankingValue')],
    [t('seeding'), t(`seedingValue.${r.seedingMethod}`)],
    ...(r.roster
      ? ([
          [t('roster'), t('rosterValue', { min: r.roster.min, max: r.roster.max })],
          [t('rosterLock'), t(`rosterLockValue.${r.roster.lock}`)],
          [t('lateAdditions'), String(r.roster.lateAdditions)],
        ] as [string, string][])
      : []),
    [t('registration'), t(`approvalValue.${r.registration.approval}`)],
    [t('waitingList'), r.registration.waitingList ? t('yes') : t('no')],
    [t('checkIn'), r.entryCheckIn ? t('yes') : t('no')],
    [t('verifiedGameId'), c.requiresVerifiedGameId ? t('yes') : t('no')],
    [t('resultHours'), t('hours', { count: r.deadlines.resultSubmissionHours })],
    [t('noShow'), t('minutes', { count: r.deadlines.noShowMinutes })],
    [t('postponement'), t(`postponementValue.${r.deadlines.postponement}`)],
    [t('evidence'), t(`evidenceValue.${r.evidencePolicy}`)],
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <Card>
        <h2 className="mb-1 text-2xl">{t('title', { version: c.rules.versionNo })}</h2>
        <p className="mb-4 text-sm text-ink-muted">{t('since', { date: dt(c.rules.createdAt) })}</p>
        <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {r.contactUrl && (
          <p className="mt-4 text-sm">
            <a
              href={r.contactUrl}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="text-accent hover:underline"
            >
              {t('contact')}
            </a>
          </p>
        )}
      </Card>

      <div className="flex min-w-0 flex-col gap-5">
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-xl">
            <History className="size-5 text-ink-muted" aria-hidden />
            {t('history')}
          </h2>
          <ol className="flex flex-col gap-3">
            {[...c.ruleHistory].reverse().map((v) => (
              <li key={v.versionNo} className="text-sm">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {t('version', { version: v.versionNo })}
                  {v.critical && <Chip tone="amber">{t('critical')}</Chip>}
                  {v.versionNo === c.rules.versionNo && <Chip tone="green">{t('current')}</Chip>}
                </p>
                <p className="text-xs text-ink-muted">{dt(v.createdAt)}</p>
                {v.changelog && (
                  <p dir="auto" className="mt-1">
                    {v.changelog}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Card>

        {draw && draw.stages.length > 0 && (
          <Card>
            <h2 className="mb-1 flex items-center gap-2 text-xl">
              <Shuffle className="size-5 text-ink-muted" aria-hidden />
              {t('drawTitle')}
            </h2>
            <p className="mb-3 text-sm text-ink-muted">{t('drawHint')}</p>
            {draw.seeds.length > 0 && (
              <>
                <h3 className="mb-1 text-sm font-semibold">{t('seeds')}</h3>
                <ol className="mb-3 flex flex-col gap-1 text-sm">
                  {draw.seeds.map((s) => (
                    <li key={s.entryId} className="flex gap-2">
                      <span className="w-6 tabular text-ink-muted">{s.seed}</span>
                      <bdi>{names.get(s.entryId)?.name ?? ''}</bdi>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {draw.stages
              .filter((s) => s.type !== 'playoff')
              .map((s) => (
                <div key={s.id} className="mt-2">
                  <h3 className="text-sm font-semibold">{stageName(s)}</h3>
                  <ul className="mt-1 flex flex-col gap-2">
                    {s.draws.map((d) => (
                      <li
                        key={d.revision}
                        className="rounded-[var(--radius-control)] bg-surface-2 px-3 py-2 text-xs"
                      >
                        <p className="flex flex-wrap items-center gap-2 text-sm">
                          {t('revision', { revision: d.revision })}
                          {d.authoritative ? (
                            <Chip tone="green">{t('authoritative')}</Chip>
                          ) : (
                            <Chip tone="neutral">{t('superseded')}</Chip>
                          )}
                        </p>
                        <p className="mt-1 text-ink-muted">
                          {dt(d.performedAt)} · {d.algorithm} · {d.algorithmVersion}
                        </p>
                        {d.redrawReason && (
                          <p className="mt-1" dir="auto">
                            {t('redrawReason', { reason: d.redrawReason })}
                          </p>
                        )}
                        <p
                          className="mt-1 break-all font-mono text-[0.7rem] text-ink-muted"
                          dir="ltr"
                        >
                          {d.randomness}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </Card>
        )}
      </div>
    </div>
  );
}
