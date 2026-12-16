import { getTranslations } from '@/lib/copy';
import { AuthShell } from '@/components/ui';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { RegisterForm } from './register-form';

export async function generateMetadata() {
  const t = await getTranslations('register');
  return { title: t('title') };
}

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect('/dashboard');
  const t = await getTranslations('register');
  return (
    <AuthShell title={t('title')}>
      <RegisterForm />
    </AuthShell>
  );
}
