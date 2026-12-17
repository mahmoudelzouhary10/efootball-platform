import type { OrganizerAdminResponse } from '@efp/contracts';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, isStaff, serverGet } from '@/lib/session';
import { OrganizerAdmin } from './organizer-admin';

export async function generateMetadata() {
  const t = await getTranslations('organizerAdmin');
  return { title: t('title') };
}

export default async function OrganizersAdminPage() {
  const user = await getCurrentUser();
  if (!isStaff(user)) notFound();
  const res = await serverGet<OrganizerAdminResponse>('/admin/organizers');
  if (!res.ok && isMfaCode(res.code)) return <MfaGate code={res.code} />;
  if (!res.ok) notFound();
  const t = await getTranslations('organizerAdmin');
  const roles = user?.roles ?? [];
  return (
    <PageContainer>
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-muted">{t('intro')}</p>
      <OrganizerAdmin
        data={res.data}
        isOwner={roles.includes('owner')}
        canManage={roles.includes('owner') || roles.includes('admin')}
        me={user!.username}
      />
    </PageContainer>
  );
}
