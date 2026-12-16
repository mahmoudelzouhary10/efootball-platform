import type { StaffResponse } from '@efp/contracts';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { PageContainer } from '@/components/ui';
import { getCurrentUser, serverGet } from '@/lib/session';
import { StaffManager } from './staff-manager';

export async function generateMetadata() {
  const t = await getTranslations('staff');
  return { title: t('title') };
}

export default async function StaffPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getCurrentUser();
  if (!user?.roles.some((r) => r === 'owner' || r === 'admin')) notFound();
  const res = await serverGet<StaffResponse>('/admin/staff');
  if (!res.ok && isMfaCode(res.code)) return <MfaGate code={res.code} />;
  if (!res.ok) notFound();
  const t = await getTranslations('staff');

  return (
    <PageContainer>
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t('intro')}</p>
      <StaffManager data={res.data} isOwner={user.roles.includes('owner')} me={user.username} />
    </PageContainer>
  );
}
