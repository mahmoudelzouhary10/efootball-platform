import type { EntryItem } from '@efp/contracts';
import { Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RosterList } from '@/components/competition/roster';
import { EntrantName, EntryStatusChip } from '@/components/competition/parts';
import { GameIdStatus } from '@/components/identity';
import { Chip, EmptyState } from '@/components/ui';
import { entrantOf } from '@/lib/competition';
import { getTranslations } from '@/lib/copy';
import { getCompetition, getEntries } from '../../data';

type Params = { params: Promise<{ slug: string }> };

export default async function EntrantsPage({ params }: Params) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  if (!res.ok) notFound();
  const c = res.data;
  const [t, list] = await Promise.all([getTranslations('competitions'), getEntries(slug)]);
  const confirmed = list?.confirmed ?? [];
  const waitlisted = list?.waitlisted ?? [];

  if (!confirmed.length && !waitlisted.length) {
    return (
      <EmptyState
        icon={<Users className="size-5" aria-hidden />}
        title={t('entrantsPage.none')}
        description={t('entrantsPage.noneHint')}
        action={
          <Link
            href={`/competitions/${slug}`}
            className="text-sm font-medium text-accent hover:underline"
          >
            {t('entrantsPage.howToEnter')}
          </Link>
        }
      />
    );
  }

  const row = (e: EntryItem) => (
    <li key={e.id} className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EntrantName entrant={entrantOf(e) ?? undefined} fallback="" />
        <div className="flex items-center gap-2">
          {e.player && <GameIdStatus verified={e.player.gameIdVerified} />}
          {e.rosterState === 'locked' && <Chip tone="neutral">{t('roster.locked')}</Chip>}
          {e.rosterState === 'incomplete' && <Chip tone="amber">{t('roster.incomplete')}</Chip>}
          {e.checkedInAt && <Chip tone="green">{t('entrantsPage.checkedIn')}</Chip>}
          {e.status !== 'confirmed' && (
            <EntryStatusChip status={e.status} waitlistPosition={e.waitlistPosition} />
          )}
        </div>
      </div>
      {e.roster && (
        <details className="group mt-2">
          <summary className="cursor-pointer text-sm text-accent">
            {t('entrantsPage.roster', { count: e.roster.filter((m) => !m.departed).length })}
          </summary>
          <div className="mt-2">
            <RosterList roster={e.roster} />
          </div>
        </details>
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="confirmed">
        <h2 id="confirmed" className="mb-3 flex items-baseline justify-between text-2xl">
          {t('entrantsPage.confirmed')}
          <span className="text-sm font-normal text-ink-muted tabular">
            {t('overview.entriesValue', { confirmed: c.confirmedCount, capacity: c.capacity })}
          </span>
        </h2>
        {confirmed.length ? (
          <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-control)] bg-surface">
            {confirmed.map(row)}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{t('entrantsPage.noConfirmed')}</p>
        )}
      </section>
      {waitlisted.length > 0 && (
        <section aria-labelledby="waitlist">
          <h2 id="waitlist" className="mb-1 text-2xl">
            {t('entrantsPage.waitlist')}
          </h2>
          <p className="mb-3 text-sm text-ink-muted">{t('entrantsPage.waitlistHint')}</p>
          <ol className="flex flex-col divide-y divide-line rounded-[var(--radius-control)] bg-surface">
            {waitlisted.map(row)}
          </ol>
        </section>
      )}
    </div>
  );
}
