import type { CompetitionListResponse, CompetitionSummary } from '@efp/contracts';
import { Info, Trophy } from 'lucide-react';
import Link from 'next/link';
import { PitchLines, StatusChip, TierChip } from '@/components/competition/parts';
import { buttonClass, cx, EmptyState, PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGet } from '@/lib/session';
import { getFormatter } from '@/lib/time-server';

export async function generateMetadata() {
  const t = await getTranslations('competitions.discover');
  return { title: t('title') };
}

const FILTERS = ['all', 'open', 'clan', 'individual'] as const;
type Filter = (typeof FILTERS)[number];

export default async function CompetitionsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const show = ((await searchParams).show ?? 'all') as Filter;
  const filter: Filter = FILTERS.includes(show) ? show : 'all';
  const [t, format, list, user] = await Promise.all([
    getTranslations('competitions.discover'),
    getFormatter(),
    serverGet<CompetitionListResponse>('/competitions'),
    getCurrentUser(),
  ]);
  const items = (list.ok ? list.data.items : []).filter((c) => {
    if (filter === 'open') return c.status === 'registration_open';
    if (filter === 'clan') return c.entryType === 'clan';
    if (filter === 'individual') return c.entryType === 'individual';
    return true;
  });
  const dt = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  const line = (c: CompetitionSummary) => {
    if (c.status === 'published') return t('opens', { date: dt(c.registrationOpensAt) });
    if (c.status === 'registration_open') return t('closes', { date: dt(c.registrationClosesAt) });
    return null;
  };

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl sm:text-5xl">{t('title')}</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t('subtitle')}</p>
        </div>
        {user && (
          <Link href="/me/competitions" className={buttonClass('secondary', 'md')}>
            {t('organize')}
          </Link>
        )}
      </div>

      <nav aria-label={t('filter')} className="-mx-4 mb-6 overflow-x-auto px-4">
        <ul className="flex min-w-max gap-1 rounded-full bg-surface-2 p-1 text-sm">
          {FILTERS.map((f) => (
            <li key={f}>
              <Link
                href={f === 'all' ? '/competitions' : `/competitions?show=${f}`}
                aria-current={f === filter ? 'page' : undefined}
                className={cx(
                  'inline-flex min-h-10 items-center rounded-full px-4',
                  f === filter
                    ? 'bg-chalk text-chalk-ink font-semibold'
                    : 'text-ink-muted hover:text-ink',
                )}
              >
                {t(`filters.${f}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {items.length === 0 ? (
        <EmptyState
          icon={<Trophy className="size-5" aria-hidden />}
          title={filter === 'all' ? t('empty') : t('emptyFiltered')}
          description={t('emptyHint')}
          action={
            filter !== 'all' ? (
              <Link href="/competitions" className={buttonClass('secondary', 'md')}>
                {t('showAll')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/competitions/${c.slug}`}
                className="hero-board flex min-h-48 flex-col justify-between gap-4 p-5 transition hover:brightness-110"
              >
                <PitchLines />
                <div className="relative flex flex-wrap gap-2">
                  <TierChip c={c} />
                  <StatusChip status={c.status} />
                </div>
                <div className="relative">
                  <h2 className="text-2xl">
                    <bdi>{c.name}</bdi>
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {t(c.entryType === 'clan' ? 'clan' : 'individual')} ·{' '}
                    {t('places', { confirmed: c.confirmedCount, capacity: c.capacity })}
                  </p>
                  {line(c) && <p className="mt-1 text-xs text-ink-muted">{line(c)}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-8 flex items-start gap-2 rounded-[var(--radius-control)] bg-surface px-4 py-3 text-sm text-ink-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t('tiers')}
      </p>
    </PageContainer>
  );
}
