import type {
  CompetitionDrawResponse,
  CompetitionManageResponse,
  ManageEntryListResponse,
} from '@efp/contracts';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { StatusChip, TierChip } from '@/components/competition/parts';
import { buttonClass, PageContainer } from '@/components/ui';
import { entrantOf } from '@/lib/competition';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGet } from '@/lib/session';
import { getFormatter } from '@/lib/time-server';
import { EntriesPanel } from './entries-panel';
import { NextStep, type Problem } from './next-step';
import { RulesPanel } from './rules-panel';
import { StaffPanel } from './staff-panel';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params) {
  const { slug } = await params;
  const t = await getTranslations('competitions.manage');
  return { title: t('metaTitle', { slug }) };
}

/**
 * The organizer's dashboard: one next step, the problems that block the competition, entries,
 * staff and rules. Every action goes through the API, which checks permissions and the state
 * again; this page only offers what the current state allows.
 */
export default async function ManagePage({ params }: Params) {
  const { slug } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const enc = encodeURIComponent(slug);
  const res = await serverGet<CompetitionManageResponse>(`/competitions/${enc}/manage`);
  if (!res.ok) notFound();
  const c = res.data;
  const [t, format, entriesRes, drawRes] = await Promise.all([
    getTranslations('competitions.manage'),
    getFormatter(),
    serverGet<ManageEntryListResponse>(`/competitions/${enc}/manage/entries`),
    c.publishedAt ? serverGet<CompetitionDrawResponse>(`/competitions/${enc}/draw`) : null,
  ]);
  const entries = entriesRes.ok ? entriesRes.data.items : [];
  const draw = drawRes?.ok ? drawRes.data : null;
  const dt = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  const pending = entries.filter((e) => e.status === 'pending');
  const waitlisted = entries.filter((e) => e.status === 'waitlisted');
  const confirmed = entries.filter((e) => e.status === 'confirmed');
  const incomplete = entries.filter(
    (e) =>
      e.rosterState === 'incomplete' && ['pending', 'confirmed', 'waitlisted'].includes(e.status),
  );
  const failedNotices = c.ruleExceptions.reduce((n, x) => n + x.notices.failed, 0);
  const openException = c.ruleExceptions.find(
    (x) => x.status === 'pending' || (x.status === 'approved' && !x.appliedAt),
  );
  const problems: Problem[] = [
    ...(pending.length
      ? [
          {
            key: 'pending',
            text: t('problems.pending', { count: pending.length }),
            blocking: ['registration_closed', 'entry_check_in'].includes(c.status),
          },
        ]
      : []),
    ...(incomplete.length
      ? [
          {
            key: 'incomplete',
            text: t('problems.incomplete', { count: incomplete.length }),
            blocking: true,
          },
        ]
      : []),
    ...(c.capacityReview === 'pending'
      ? [{ key: 'capacity', text: t('problems.capacity'), blocking: c.status === 'draft' }]
      : []),
    ...(failedNotices
      ? [{ key: 'notices', text: t('problems.notices', { count: failedNotices }), blocking: true }]
      : []),
    ...(openException
      ? [{ key: 'exception', text: t('problems.exception'), blocking: false }]
      : []),
    ...(c.isOfficial && !c.staff.some((s) => s.role === 'referee')
      ? [{ key: 'referee', text: t('problems.referee'), blocking: true }]
      : []),
  ];
  const isOwner = user.roles.includes('owner');
  const checkedIn = confirmed.filter((e) => e.checkedInAt).length;

  return (
    <PageContainer>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-2">
            <TierChip c={c} />
            <StatusChip status={c.status} />
          </div>
          <h1 className="text-4xl">
            <bdi>{c.name}</bdi>
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {t('subtitle', { version: c.rules.versionNo })}
            {!c.canManage && ` · ${t('refereeView')}`}
          </p>
        </div>
        {c.publishedAt && (
          <Link href={`/competitions/${c.slug}`} className={buttonClass('secondary', 'md')}>
            <ExternalLink className="size-4" aria-hidden />
            {t('publicPage')}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {c.canManage && (
            <NextStep
              c={c}
              draw={draw}
              problems={problems}
              isOwner={isOwner}
              entries={confirmed.map((e) => ({ id: e.id, name: entrantOf(e)?.name ?? '' }))}
              dates={{
                opens: dt(c.registrationOpensAt),
                closes: dt(c.registrationClosesAt),
                checkInOpens: c.entryCheckInOpensAt ? dt(c.entryCheckInOpensAt) : null,
                checkInCloses: c.entryCheckInClosesAt ? dt(c.entryCheckInClosesAt) : null,
                rosterLock: c.rosterLockAt ? dt(c.rosterLockAt) : null,
              }}
            />
          )}
          <EntriesPanel c={c} entries={entries} canManage={c.canManage} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label={t('numbers')} className="grid grid-cols-2 gap-3">
            {[
              [t('tiles.confirmed'), `${c.confirmedCount}/${c.capacity}`],
              [t('tiles.pending'), String(pending.length)],
              [t('tiles.waitlist'), String(waitlisted.length)],
              [
                c.rules.rules.entryCheckIn ? t('tiles.checkedIn') : t('tiles.staff'),
                c.rules.rules.entryCheckIn
                  ? `${checkedIn}/${confirmed.length}`
                  : String(c.staff.length),
              ],
            ].map(([k, v]) => (
              <div key={k} className="rounded-[var(--radius-card)] bg-surface p-4">
                <p className="text-xs text-ink-muted">{k}</p>
                <p className="score text-3xl">{v}</p>
              </div>
            ))}
          </section>
          <StaffPanel c={c} />
          <RulesPanel c={c} />
        </div>
      </div>
    </PageContainer>
  );
}
