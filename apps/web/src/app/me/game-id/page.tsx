import type { MyVerificationResponse } from '@efp/contracts';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { buttonClass, Card, PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGetOr404 } from '@/lib/session';
import { ConflictClaim, VerifyPanel } from './verify-panel';

export async function generateMetadata() {
  const t = await getTranslations('gameId');
  return { title: t('title') };
}

export default async function GameIdPage() {
  const user = await getCurrentUser();
  if (!user) return redirect('/login');
  const [t, data] = await Promise.all([
    getTranslations('gameId'),
    serverGetOr404<MyVerificationResponse>('/me/game-id'),
  ]);
  return (
    <PageContainer>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
          <p className="mt-2 text-sm text-ink-muted">{t('intro')}</p>
          <p className="mt-2 text-sm font-medium">{t('never')}</p>
        </div>
        {data.identity ? (
          <VerifyPanel data={data} />
        ) : (
          <Card className="flex flex-col items-start gap-3">
            <p>{t('noProfile')}</p>
            <Link href="/me/profile" className={buttonClass('primary')}>
              {t('createProfile')}
            </Link>
          </Card>
        )}
        {data.identity && <ConflictClaim />}
      </div>
    </PageContainer>
  );
}
