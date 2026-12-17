import type { PublicPlayerProfileResponse } from '@efp/contracts';
import { getTranslations } from '@/lib/copy';
import { getFormatter } from '@/lib/time-server';
import { Avatar, ClanTag, Country, Crest, GameIdStatus, RoleBadge } from '@/components/identity';
import { buttonClass, Card, PageContainer } from '@/components/ui';
import Link from 'next/link';
import { getCurrentUser, serverGetOr404 } from '@/lib/session';

type Params = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Params) {
  const { username } = await params;
  return { title: `@${username}` };
}

export default async function PlayerPage({ params }: Params) {
  const { username } = await params;
  const [player, user] = await Promise.all([
    serverGetOr404<PublicPlayerProfileResponse>(`/players/${encodeURIComponent(username)}`),
    getCurrentUser(),
  ]);
  const [t, format] = await Promise.all([getTranslations('player'), getFormatter()]);
  const isMe = user?.username.toLowerCase() === player.username.toLowerCase();

  return (
    <PageContainer>
      {/* Player card: the profile as a matchday graphic */}
      <section className="hero-board">
        <div className="flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:items-center sm:gap-7 sm:p-8 sm:text-start">
          <Avatar url={player.avatarUrl} name={player.displayName} size="xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-4xl sm:text-5xl">
              <bdi>{player.displayName}</bdi>
            </h1>
            <p className="mt-1 text-ink-muted" dir="ltr">
              @{player.username}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm sm:justify-start">
              <Country code={player.countryCode} />
              <span className="text-ink-muted">
                {t('joined', {
                  date: format.dateTime(new Date(player.createdAt), {
                    month: 'long',
                    year: 'numeric',
                  }),
                })}
              </span>
            </div>
          </div>
          {isMe && (
            <Link href="/me/profile" className={buttonClass('secondary', 'sm')}>
              {t('edit')}
            </Link>
          )}
        </div>
      </section>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-ink-muted">{t('gameId')}</h2>
          {/* Public profiles show the verification status only; the ID itself is never sent here. */}
          <GameIdStatus verified={player.gameIdVerified} />
          <p className="mt-3 text-sm text-ink-muted">{t('gameIdPrivate')}</p>
          {isMe && (
            <Link
              href="/me/profile"
              className="mt-2 inline-block text-sm text-accent underline-offset-4 hover:underline"
            >
              {t('gameIdOwnerLink')}
            </Link>
          )}
          {!player.gameIdVerified && (
            <p className="mt-3 text-xs text-ink-muted">{t('gameIdNotice')}</p>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-ink-muted">{t('clan')}</h2>
          {player.clan ? (
            <Link href={`/clans/${player.clan.tag}`} className="group flex items-center gap-4">
              <Crest
                logoUrl={player.clan.logoUrl}
                tag={player.clan.tag}
                name={player.clan.name}
                size="md"
              />
              <div className="min-w-0">
                <p className="[overflow-wrap:anywhere] font-display text-lg font-semibold group-hover:text-accent">
                  <bdi>{player.clan.name}</bdi>
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <ClanTag tag={player.clan.tag} className="text-xs" />
                  <RoleBadge role={player.clan.role} />
                </div>
              </div>
            </Link>
          ) : (
            <p className="text-ink-muted">{t('noClan')}</p>
          )}
        </Card>

        {player.bio && (
          <Card className="md:col-span-2">
            <h2 className="mb-2 text-sm font-semibold text-ink-muted">{t('bio')}</h2>
            <p dir="auto" className="whitespace-pre-line">
              {player.bio}
            </p>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
