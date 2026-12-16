import { getTranslations } from '@/lib/copy';
import { Alert, AuthShell } from '@/components/ui';
import { ResetPasswordForm } from './reset-password-form';

export async function generateMetadata() {
  const t = await getTranslations('reset');
  return { title: t('title') };
}

export default async function ResetPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const t = await getTranslations('reset');
  return (
    <AuthShell title={t('title')}>
      {typeof token === 'string' && token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert tone="error">{t('missingToken')}</Alert>
      )}
    </AuthShell>
  );
}
