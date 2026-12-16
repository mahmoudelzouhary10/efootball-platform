import type { ConflictListResponse, VerificationQueueResponse } from '@efp/contracts';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, isStaff, serverGet } from '@/lib/session';
import { ReviewQueue } from './review-queue';

export async function generateMetadata() {
  const t = await getTranslations('gameIdReview');
  return { title: t('title') };
}

export default async function GameIdReviewPage() {
  const user = await getCurrentUser();
  if (!isStaff(user)) notFound();
  const [queue, conflicts] = await Promise.all([
    serverGet<VerificationQueueResponse>('/admin/game-id/queue'),
    serverGet<ConflictListResponse>('/admin/game-id/conflicts'),
  ]);
  if (!queue.ok && isMfaCode(queue.code)) return <MfaGate code={queue.code} />;
  if (!queue.ok || !conflicts.ok) notFound();
  const t = await getTranslations('gameIdReview');
  return (
    <PageContainer>
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t('intro')}</p>
      <ReviewQueue
        queue={queue.data}
        conflicts={conflicts.data.items}
        canRevoke={!!user?.roles.some((r) => r === 'owner' || r === 'admin')}
      />
    </PageContainer>
  );
}
