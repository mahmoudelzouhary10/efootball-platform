import { Compass } from 'lucide-react';
import { getTranslations } from '@/lib/copy';
import { EmptyState, PageContainer, buttonClass } from '@/components/ui';
import Link from 'next/link';

export default async function NotFound() {
  const t = await getTranslations('common');
  return (
    <PageContainer narrow>
      <EmptyState
        icon={<Compass className="size-6" aria-hidden />}
        title={t('notFoundTitle')}
        description={t('notFoundBody')}
        action={
          <Link href="/" className={buttonClass('secondary')}>
            {t('toHome')}
          </Link>
        }
      />
    </PageContainer>
  );
}
