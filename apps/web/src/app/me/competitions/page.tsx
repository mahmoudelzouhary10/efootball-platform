import type { CompetitionListResponse, MyOrganizerResponse } from '@efp/contracts';
import { Plus, Trophy } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { StatusChip, TierChip } from '@/components/competition/parts';
import { Alert, buttonClass, EmptyState, PageContainer, SectionHeader } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGet } from '@/lib/session';
import { getFormatter } from '@/lib/time-server';

export async function generateMetadata() {
  const t = await getTranslations('competitions.mine');
  return { title: t('title') };
}

/** Competitions the user organizes or is staff of. */
export default async function MyCompetitionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const [t, format, list, organizer] = await Promise.all([
    getTranslations('competitions.mine'),
    getFormatter(),
    serverGet<CompetitionListResponse>('/me/competitions'),
    serverGet<MyOrganizerResponse>('/me/organizer'),
  ]);
  const o = organizer.ok ? organizer.data : null;
  const canCreate = !!o?.tier && o.status === 'active' && o.policyAccepted;
  const items = list.ok ? list.data.items : [];

  return (
    <PageContainer>
      <SectionHeader
        as="h1"
        title={t('title')}
        description={t('subtitle')}
        action={
          canCreate ? (
            <Link href="/competitions/new" className={buttonClass('primary', 'md')}>
              <Plus className="size-4" aria-hidden />
              {t('new')}
            </Link>
          ) : undefined
        }
      />
      {!canCreate && (
        <div className="mb-5">
          <Alert
            tone="info"
            action={
              <Link href="/me/organizer" className={buttonClass('secondary', 'sm')}>
                {t('becomeOrganizer')}
              </Link>
            }
          >
            {o?.status === 'suspended' ? t('suspended') : t('notOrganizer')}
          </Alert>
        </div>
      )}
      {items.length === 0 ? (
        <EmptyState
          icon={<Trophy className="size-5" aria-hidden />}
          title={t('empty')}
          description={canCreate ? t('emptyHint') : t('emptyStaffHint')}
          action={
            canCreate ? (
              <Link href="/competitions/new" className={buttonClass('primary', 'md')}>
                {t('new')}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-card)] bg-surface">
          {items.map((c) => (
            <li
              key={c.id}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-display text-lg font-bold">
                  <bdi>{c.name}</bdi>
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  <StatusChip status={c.status} />
                  <TierChip c={c} />
                  <span>
                    {c.organizer.username === user.username ? t('youOrganize') : t('youStaff')}
                  </span>
                  <span className="tabular">
                    {t('places', { confirmed: c.confirmedCount, capacity: c.capacity })}
                  </span>
                  <span>
                    {t('closes', {
                      date: format.dateTime(new Date(c.registrationClosesAt), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }),
                    })}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                {c.publishedAt && (
                  <Link href={`/competitions/${c.slug}`} className={buttonClass('ghost', 'sm')}>
                    {t('view')}
                  </Link>
                )}
                <Link
                  href={`/competitions/${c.slug}/manage`}
                  className={buttonClass('secondary', 'sm')}
                >
                  {t('manage')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
