import type { RedrawRequestItem, RuleExceptionQueueResponse } from '@efp/contracts';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, isStaff, serverGet } from '@/lib/session';
import { DecisionQueues } from './decision-queues';

export async function generateMetadata() {
  const t = await getTranslations('competitions.admin');
  return { title: t('title') };
}

/** Rule exceptions and redraw requests: decided by reviewers who take no part in the competition. */
export default async function CompetitionDecisionsPage() {
  const user = await getCurrentUser();
  if (!isStaff(user)) notFound();
  const [exceptions, redraws] = await Promise.all([
    serverGet<RuleExceptionQueueResponse>('/admin/rule-exceptions'),
    serverGet<RedrawRequestItem[]>('/admin/redraw-requests'),
  ]);
  if (!exceptions.ok && isMfaCode(exceptions.code)) return <MfaGate code={exceptions.code} />;
  if (!exceptions.ok || !redraws.ok) notFound();
  const t = await getTranslations('competitions.admin');
  return (
    <PageContainer>
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t('intro')}</p>
      <DecisionQueues exceptions={exceptions.data.items} redraws={redraws.data} />
    </PageContainer>
  );
}
