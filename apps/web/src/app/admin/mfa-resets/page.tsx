import type { MfaResetListResponse } from '@efp/contracts';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGet } from '@/lib/session';
import { ResetQueue } from './reset-queue';

export async function generateMetadata() {
  const t = await getTranslations('mfaResets');
  return { title: t('title') };
}

export default async function MfaResetsPage() {
  const user = await getCurrentUser();
  if (!user?.roles.some((r) => r === 'owner' || r === 'admin')) notFound();
  const res = await serverGet<MfaResetListResponse>('/admin/mfa-resets');
  if (!res.ok && isMfaCode(res.code)) return <MfaGate code={res.code} />;
  if (!res.ok) notFound();
  const t = await getTranslations('mfaResets');
  return (
    <PageContainer>
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t('intro')}</p>
      <ResetQueue
        items={res.data.items}
        isOwner={user.roles.includes('owner')}
        me={user.username}
      />
    </PageContainer>
  );
}
