import { PageContainer } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { InstallGuide } from './install-guide';

export async function generateMetadata() {
  const t = await getTranslations('pwa');
  return { title: t('installTitle') };
}

export default async function InstallPage() {
  const t = await getTranslations('pwa');
  return (
    <PageContainer>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{t('installTitle')}</h1>
          <p className="mt-2 text-sm text-ink-muted">{t('installIntro')}</p>
        </div>
        <InstallGuide />
      </div>
    </PageContainer>
  );
}
