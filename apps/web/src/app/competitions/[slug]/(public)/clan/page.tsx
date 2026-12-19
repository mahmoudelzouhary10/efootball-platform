import type { ClanDetailResponse } from '@efp/contracts';
import { Shield } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonClass, EmptyState } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { serverGet } from '@/lib/session';
import { getFormatter } from '@/lib/time-server';
import { getCompetition, getParticipation } from '../../data';
import { ClanEntryManager } from './clan-entry-manager';

type Params = { params: Promise<{ slug: string }> };

/** The clan's entry: registration with a roster, roster changes, captain, check-in, withdrawal. */
export default async function ClanEntryPage({ params }: Params) {
  const { slug } = await params;
  const res = await getCompetition(slug);
  if (!res.ok || res.data.entryType !== 'clan') notFound();
  const c = res.data;
  const [t, format, p] = await Promise.all([
    getTranslations('competitions.clanPage'),
    getFormatter(),
    getParticipation(slug),
  ]);
  if (!p?.clan) {
    return (
      <EmptyState
        icon={<Shield className="size-5" aria-hidden />}
        title={t('noClan')}
        description={t('noClanHint')}
        action={
          <Link href={p ? '/clans' : '/login'} className={buttonClass('primary', 'md')}>
            {p ? t('findClan') : t('logIn')}
          </Link>
        }
      />
    );
  }
  const clanRes = await serverGet<ClanDetailResponse>(`/clans/${encodeURIComponent(p.clan.tag)}`);
  const members = clanRes.ok ? clanRes.data.members : [];
  const rules = c.rules.rules;
  const lockAt =
    rules.roster?.lock === 'scheduled' && c.rosterLockAt ? c.rosterLockAt : c.registrationClosesAt;

  return (
    <ClanEntryManager
      slug={slug}
      clan={p.clan}
      members={members}
      requiresVerified={c.requiresVerifiedGameId}
      limits={{ min: rules.roster?.min ?? 1, max: rules.roster?.max ?? 30 }}
      lockText={format.dateTime(new Date(lockAt), { dateStyle: 'medium', timeStyle: 'short' })}
      deadlinePassed={Date.parse(lockAt) <= Date.now()}
      canRegister={p.canRegister}
      blockers={p.blockers.filter((b) => b.code !== 'already_registered').map((b) => b.message)}
      checkInOpen={c.status === 'entry_check_in'}
      withdrawable={['registration_open', 'registration_closed', 'entry_check_in'].includes(
        c.status,
      )}
    />
  );
}
