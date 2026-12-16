import { AuthShell } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { TokenAction } from '../token-action';

export async function generateMetadata() {
  const t = await getTranslations('mfaReset');
  return { title: t('cancelTitle') };
}

export default async function MfaResetCancelPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const t = await getTranslations('mfaReset');
  return (
    <AuthShell title={t('cancelTitle')}>
      <TokenAction
        token={typeof token === 'string' && token ? token : null}
        endpoint="/auth/mfa/reset-request/cancel"
        body={t('cancelBody')}
        button={t('cancelButton')}
        done={t('cancelDone')}
      />
    </AuthShell>
  );
}
