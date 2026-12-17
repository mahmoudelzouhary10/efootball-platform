import type { MfaStatusResponse, MyOrganizerResponse } from '@efp/contracts';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGetOr404 } from '@/lib/session';
import { OrganizerPanel } from './organizer-panel';

export async function generateMetadata() {
  const t = await getTranslations('organizer');
  return { title: t('title') };
}

export default async function OrganizerPage() {
  const user = await getCurrentUser();
  if (!user) return redirect('/login');
  const [t, data, mfa] = await Promise.all([
    getTranslations('organizer'),
    serverGetOr404<MyOrganizerResponse>('/me/organizer'),
    serverGetOr404<MfaStatusResponse>('/auth/mfa'),
  ]);
  return (
    <PageContainer>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>
          <p className="mt-2 text-sm text-ink-muted">{t('intro')}</p>
        </div>
        <OrganizerPanel data={data} mfaEnabled={mfa.enabled} />
      </div>
    </PageContainer>
  );
}
