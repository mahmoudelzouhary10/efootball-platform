import type { MyOrganizerResponse } from '@efp/contracts';
import { redirect } from 'next/navigation';
import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { getCurrentUser, serverGet } from '@/lib/session';
import { getViewerTimeZone } from '@/lib/time-server';
import { CompetitionWizard } from './wizard';

export async function generateMetadata() {
  const t = await getTranslations('competitions.wizard');
  return { title: t('title') };
}

/** Organizers only: the API refuses anyone else; this page just sends them to the right place. */
export default async function NewCompetitionPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const organizer = await serverGet<MyOrganizerResponse>('/me/organizer');
  const o = organizer.ok ? organizer.data : null;
  if (!o?.tier || o.status !== 'active' || !o.policyAccepted) redirect('/me/organizer');
  const [t, zone] = await Promise.all([
    getTranslations('competitions.wizard'),
    getViewerTimeZone(),
  ]);
  return (
    <PageContainer narrow>
      <h1 className="text-4xl">{t('title')}</h1>
      <p className="mt-2 text-sm text-ink-muted">{t('subtitle')}</p>
      <CompetitionWizard tier={o.tier} zone={zone} />
    </PageContainer>
  );
}
