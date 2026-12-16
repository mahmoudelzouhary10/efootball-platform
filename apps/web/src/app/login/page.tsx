import { getTranslations } from '@/lib/copy';
import { AuthShell } from '@/components/ui';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { LoginForm } from './login-form';

export async function generateMetadata() {
  const t = await getTranslations('login');
  return { title: t('title') };
}

export default async function LoginPage() {
  if (await getCurrentUser()) redirect('/dashboard');
  const t = await getTranslations('login');
  return (
    <AuthShell title={t('title')}>
      <LoginForm />
    </AuthShell>
  );
}
