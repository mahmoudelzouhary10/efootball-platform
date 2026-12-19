import type {
  CompetitionDrawResponse,
  CompetitionResponse,
  CompetitionStandingsResponse,
  ManageEntryItem,
  ParticipationResponse,
} from '@efp/contracts';
import { CalendarClock, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EntrantName, FixtureStatusChip } from '@/components/competition/parts';
import { Card } from '@/components/ui';
import {
  entrantMap,
  fixturesOf,
  formatSummary,
  groupLetter,
  lookups,
  ordinal,
  resultMap,
  roundName,
  sourceText,
  type Entrant,
} from '@/lib/competition';
import { getTranslations, type Translator } from '@/lib/copy';
import type { Formatter } from '@/lib/time';
import { getFormatter } from '@/lib/time-server';
import { getCompetition, getDraw, getEntries, getParticipation, getStandings } from '../data';
import { ParticipationPanel, type PanelState } from './participation-panel';

type Params = { params: Promise<{ slug: string }> };

export default async function CompetitionOverview({ params }: Params) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  if (!res.ok) notFound();
  const c = res.data;
  const [t, format, draw, standings, list, participation] = await Promise.all([
    getTranslations('competitions'),
    getFormatter(),
    getDraw(slug),
    getStandings(slug),
    getEntries(slug),
    getParticipation(slug),
  ]);
  const names = entrantMap(list);
  const results = resultMap(standings);
  const { fixtureById, stageById } = lookups(draw);
  const myEntry = participation?.entry ?? participation?.clan?.entry ?? null;
  const mine = fixturesOf(draw, myEntry?.id ?? null);
  const dt = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const panel = panelState(c, participation, myEntry, draw, standings, names, t, dt);
  const rules = c.rules.rules;

  const dates: [string, string | null][] = [
    [t('dates.opens'), c.registrationOpensAt],
    [t('dates.closes'), c.registrationClosesAt],
    [
      t('dates.rosterLock'),
      c.entryType === 'clan' ? (c.rosterLockAt ?? c.registrationClosesAt) : null,
    ],
    [t('dates.checkInOpens'), c.entryCheckInOpensAt],
    [t('dates.checkInCloses'), c.entryCheckInClosesAt],
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <ParticipationPanel s={panel} />

        {mine.length > 0 && (
          <Card>
            <h2 className="mb-3 text-xl">{t('overview.yourFixtures')}</h2>
            <ul className="flex flex-col divide-y divide-line">
              {mine.map(({ stage, fixture: f }) => {
                const opponentId = f.home === myEntry!.id ? f.away : f.home;
                const opponentSrc = f.home === myEntry!.id ? f.awaySource : f.homeSource;
                const r = results.get(f.id);
                return (
                  <li
                    key={f.id}
                    className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-ink-muted">
                        {roundName(stage, f.round)}
                        {stage.type === 'groups' &&
                          ` · ${t('groupName', { group: groupLetter(f.groupNo) })}`}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-sm text-ink-muted">{t('overview.versus')}</span>
                        <EntrantName
                          entrant={opponentId ? names.get(opponentId) : undefined}
                          fallback={sourceText(opponentSrc, fixtureById, stageById)}
                        />
                      </div>
                      {f.status !== 'bye' && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
                          <CalendarClock className="size-3.5" aria-hidden />
                          {t('overview.window', {
                            from: dt(f.windowOpensAt),
                            to: dt(f.windowClosesAt),
                          })}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {r && (
                        <span className="score text-lg">
                          {r.homeScore}–{r.awayScore}
                        </span>
                      )}
                      <FixtureStatusChip fixture={f} result={r} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {rules.description && (
          <Card>
            <h2 className="mb-3 text-xl">{t('overview.about')}</h2>
            <p dir="auto" className="whitespace-pre-line leading-relaxed">
              {rules.description}
            </p>
          </Card>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <Card>
          <h2 className="mb-3 flex items-center justify-between gap-2 text-xl">
            {t('overview.format')}
            <Link
              href={`/competitions/${c.slug}/rules`}
              className="text-sm font-medium text-accent hover:underline"
            >
              {t('overview.fullRules', { version: c.rules.versionNo })}
            </Link>
          </h2>
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-muted">{t('overview.formatRow')}</dt>
            <dd>{formatSummary(rules.format)}</dd>
            <dt className="text-ink-muted">{t('overview.entries')}</dt>
            <dd className="tabular">
              {t('overview.entriesValue', { confirmed: c.confirmedCount, capacity: c.capacity })}
            </dd>
            {c.entryType === 'clan' && rules.roster && (
              <>
                <dt className="text-ink-muted">{t('overview.roster')}</dt>
                <dd>
                  {t('overview.rosterValue', { min: rules.roster.min, max: rules.roster.max })}
                </dd>
                <dt className="text-ink-muted">{t('overview.encounter')}</dt>
                <dd>{t('overview.encounterValue', { count: rules.gamesPerEncounter })}</dd>
              </>
            )}
            <dt className="text-ink-muted">{t('overview.points')}</dt>
            <dd>{t('overview.pointsValue', rules.points)}</dd>
            <dt className="text-ink-muted">{t('overview.entryRequirement')}</dt>
            <dd>
              {c.requiresVerifiedGameId ? t('overview.verifiedRequired') : t('overview.anyProfile')}
            </dd>
            <dt className="text-ink-muted">{t('overview.approval')}</dt>
            <dd>
              {rules.registration.approval === 'manual'
                ? t('overview.manual')
                : t('overview.automatic')}
              {rules.registration.waitingList ? ` · ${t('overview.waitingList')}` : ''}
            </dd>
            {rules.prizeText && (
              <>
                <dt className="text-ink-muted">{t('overview.prize')}</dt>
                <dd dir="auto">{rules.prizeText}</dd>
              </>
            )}
          </dl>
        </Card>

        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-xl">
            <ListChecks className="size-5 text-ink-muted" aria-hidden />
            {t('overview.dates')}
          </h2>
          <dl className="flex flex-col gap-2 text-sm">
            {dates
              .filter(([, v]) => v)
              .map(([label, v]) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-4">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd>
                    <time dateTime={v!} title={v!}>
                      {dt(v!)}
                    </time>
                  </dd>
                </div>
              ))}
          </dl>
          <p className="mt-3 text-xs text-ink-faint">
            {t('overview.homeZone', { zone: c.timezone })}
          </p>
        </Card>
      </div>
    </div>
  );
}

/** What the viewer sees first: one headline, the next step, the blockers. */
function panelState(
  c: CompetitionResponse,
  p: ParticipationResponse | null,
  entry: ManageEntryItem | null,
  draw: CompetitionDrawResponse | null,
  standings: CompetitionStandingsResponse | null,
  names: Map<string, Entrant>,
  t: Translator,
  dt: (iso: string) => string,
): PanelState {
  const base: PanelState = {
    slug: c.slug,
    entryType: c.entryType,
    headline: '',
    next: null,
    tone: 'blocked',
    blockers: p?.blockers ?? [],
    canRegister: !!p?.canRegister,
    wouldWaitlist: !!p?.wouldWaitlist,
    manualApproval: c.rules.rules.registration.approval === 'manual',
    canWithdraw: false,
    checkIn: null,
    clanLink: false,
    signedIn: !!p,
  };
  if (!p) return { ...base, headline: t('panel.signedOut'), tone: 'blocked' };
  const clan = p.clan;
  const official = clan && clan.role !== 'member';
  const clanLink = c.entryType === 'clan' && !!official;
  if (!entry) {
    if (p.canRegister) {
      return {
        ...base,
        clanLink,
        tone: 'needs-you',
        headline: p.wouldWaitlist ? t('panel.canWaitlist') : t('panel.canRegister'),
        next: t('panel.closesAt', { date: dt(c.registrationClosesAt) }),
      };
    }
    return { ...base, clanLink, headline: t('panel.cannotRegister') };
  }

  const checkInOpen =
    c.status === 'entry_check_in' &&
    c.entryCheckInClosesAt !== null &&
    !entry.checkedInAt &&
    (entry.status === 'confirmed' || entry.status === 'waitlisted');
  const canCheckIn =
    checkInOpen &&
    (c.entryType === 'individual' || (clan && (clan.role !== 'member' || clan.captain)));
  const withdrawable =
    c.entryType === 'individual' &&
    ['registration_open', 'registration_closed', 'entry_check_in'].includes(c.status);
  const common = {
    ...base,
    // Registered: what blocked registration no longer matters.
    blockers: [],
    clanLink,
    canWithdraw: withdrawable,
    checkIn: canCheckIn ? { kind: c.entryType, entryId: entry.id } : null,
  } satisfies PanelState;
  const who = c.entryType === 'clan' ? t('panel.yourClan') : t('panel.you');
  if (entry.status === 'pending') {
    return {
      ...common,
      tone: 'waiting',
      headline: t('panel.pending', { who }),
      next: t('panel.pendingNext'),
    };
  }
  if (entry.status === 'waitlisted') {
    return {
      ...common,
      tone: 'waiting',
      headline: t('panel.waitlisted', { who, position: entry.waitlistPosition ?? 0 }),
      next: t('panel.waitlistedNext'),
    };
  }
  if (canCheckIn) {
    return {
      ...common,
      tone: 'needs-you',
      headline: t('panel.checkInNow'),
      next: t('panel.checkInBy', { date: dt(c.entryCheckInClosesAt!) }),
    };
  }
  const rosterNote =
    clan && c.entryType === 'clan'
      ? clan.captain
        ? t('panel.captain')
        : clan.rostered
          ? t('panel.rostered')
          : t('panel.notRostered')
      : null;

  // After the draw: the next fixture, or the qualification state.
  const fixtures = fixturesOf(draw, entry.id);
  if (fixtures.length) {
    const { fixtureById, stageById } = lookups(draw);
    const open = fixtures.find(
      ({ fixture }) => fixture.status === 'scheduled' || fixture.status === 'awaiting_sources',
    );
    const qual = qualification(entry.id, draw, standings, t);
    if (open) {
      const f = open.fixture;
      const opponentSrc = f.home === entry.id ? f.awaySource : f.homeSource;
      const opponentId = f.home === entry.id ? f.away : f.home;
      const opponent = opponentId
        ? (names.get(opponentId)?.name ??
          draw!.entrants.find((e) => e.entryId === opponentId)?.name ??
          '')
        : sourceText(opponentSrc, fixtureById, stageById);
      return {
        ...common,
        canWithdraw: false,
        tone: 'needs-you',
        headline: t('panel.nextMatch', { round: roundName(open.stage, f.round), opponent }),
        next: [
          t('panel.playBetween', { from: dt(f.windowOpensAt), to: dt(f.windowClosesAt) }),
          qual,
          rosterNote,
        ]
          .filter(Boolean)
          .join(' '),
      };
    }
    return {
      ...common,
      canWithdraw: false,
      tone: 'done',
      headline: qual ?? t('panel.allPlayed'),
      next: rosterNote,
    };
  }
  const nextStep =
    c.status === 'drawn' || c.status === 'in_progress'
      ? null
      : c.entryCheckInOpensAt &&
          !entry.checkedInAt &&
          ['registration_open', 'registration_closed'].includes(c.status)
        ? t('panel.checkInLater', {
            from: dt(c.entryCheckInOpensAt),
            to: dt(c.entryCheckInClosesAt!),
          })
        : t('panel.drawNext');
  return {
    ...common,
    tone: 'done',
    headline: t('panel.confirmed', { who }),
    next: [nextStep, rosterNote].filter(Boolean).join(' '),
  };
}

/** "Group B · 2nd (provisional)" or "Qualified" or "Out", from the API's standings. */
function qualification(
  entryId: string,
  draw: CompetitionDrawResponse | null,
  standings: CompetitionStandingsResponse | null,
  t: Translator,
): string | null {
  for (const stage of standings?.stages ?? []) {
    for (const g of stage.groups) {
      const row = g.rows.find((r) => r.entryId === entryId);
      if (!row) continue;
      const where =
        stage.type === 'groups'
          ? t('groupName', { group: groupLetter(g.groupNo) })
          : t('stage.league');
      if (g.status !== 'locked') {
        return t('panel.standingProvisional', { where, place: ordinal(row.position) });
      }
      const drawStage = draw?.stages.find((s) => s.id === stage.id);
      const q = Number(
        (drawStage?.config as { qualifiersPerGroup?: number } | undefined)?.qualifiersPerGroup ?? 0,
      );
      const rank = row.finalRank ?? row.position;
      if (stage.type === 'groups') {
        return rank <= q
          ? t('panel.qualified', { where, place: ordinal(rank) })
          : t('panel.out', { where, place: ordinal(rank) });
      }
      return t('panel.finished', { where, place: ordinal(rank) });
    }
  }
  return null;
}

export type { Formatter };
