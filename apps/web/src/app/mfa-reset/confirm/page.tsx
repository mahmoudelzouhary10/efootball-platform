import { AuthShell } from '@/components/ui';
import { getTranslations } from '@/lib/copy';
import { TokenAction } from '../token-action';

export async function generateMetadata() {
  const t = await getTranslations('mfaReset');
  return { title: t('confirmTitle') };
}

export default async function MfaResetConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const t = await getTranslations('mfaReset');
  return (
    <AuthShell title={t('confirmTitle')}>
      <TokenAction
        token={typeof token === 'string' && token ? token : null}
        endpoint="/auth/mfa/reset-request/confirm"
        body={t('confirmBody')}
        button={t('confirmButton')}
        done={t('confirmDone')}
      />
    </AuthShell>
  );
}
