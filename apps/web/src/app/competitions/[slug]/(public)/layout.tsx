import { Settings } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { CompetitionTabs } from '@/components/competition/tabs';
import { PitchLines, StatusChip, TierChip } from '@/components/competition/parts';
import { buttonClass, PageContainer } from '@/components/ui';
import { formatSummary } from '@/lib/competition';
import { getTranslations } from '@/lib/copy';
import { getFormatter } from '@/lib/time-server';
import { getCompetition, getDraw, getParticipation } from '../data';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  return { title: res.ok ? res.data.name : slug };
}

/** The competition header and its sections; each section is its own page below. */
export default async function CompetitionLayout({
  params,
  children,
}: Params & { children: ReactNode }) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  if (!res.ok) notFound();
  const c = res.data;
  const [t, format, draw, participation] = await Promise.all([
    getTranslations('competitions'),
    getFormatter(),
    getDraw(slug),
    getParticipation(slug),
  ]);
  const rules = c.rules.rules;
  const when =
    c.status === 'published'
      ? t('hero.opens', {
          date: format.dateTime(new Date(c.registrationOpensAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        })
      : c.status === 'registration_open'
        ? t('hero.closes', {
            date: format.dateTime(new Date(c.registrationClosesAt), {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          })
        : null;

  return (
    <PageContainer>
      <section className="hero-board">
        <PitchLines />
        <div className="relative flex flex-col gap-4 p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <TierChip c={c} />
            <StatusChip status={c.status} />
            {c.visibility === 'unlisted' && (
              <span className="text-xs text-ink-muted">{t('hero.unlisted')}</span>
            )}
          </div>
          <h1 className="max-w-3xl text-4xl sm:text-5xl">
            <bdi>{c.name}</bdi>
          </h1>
          <p className="text-sm text-ink-muted">
            {t(c.entryType === 'clan' ? 'hero.clan' : 'hero.individual')} ·{' '}
            {formatSummary(rules.format)} ·{' '}
            {c.entryType === 'clan'
              ? t('hero.gamesPerEncounter', { count: rules.gamesPerEncounter })
              : t('hero.capacity', { count: c.capacity })}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              {t('hero.runBy')}{' '}
              <span className="font-medium text-ink" dir="ltr">
                @{c.organizer.username}
              </span>
              {when && <> · {when}</>}
            </p>
            {participation?.canManage && (
              <Link
                href={`/competitions/${c.slug}/manage`}
                className={buttonClass('secondary', 'sm')}
              >
                <Settings className="size-4" aria-hidden />
                {t('hero.manage')}
              </Link>
            )}
          </div>
        </div>
      </section>
      <CompetitionTabs slug={c.slug} hasDraw={!!draw && draw.stages.length > 0} />
      <div className="mt-6">{children}</div>
    </PageContainer>
  );
}
