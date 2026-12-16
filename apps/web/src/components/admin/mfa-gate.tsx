import { ShieldAlert } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { buttonClass, Card, PageContainer } from '@/components/ui';
import { Link } from '@/i18n/routing';

/**
 * Shown to staff when the API refuses a staff page for missing two-step verification.
 * The API decides; this only explains what to do next.
 */
export async function MfaGate({
  code,
}: {
  code: 'MFA_ENROLLMENT_REQUIRED' | 'MFA_SESSION_REQUIRED';
}) {
  const t = await getTranslations('staff');
  return (
    <PageContainer>
      <Card className="flex flex-col items-start gap-4">
        <div className="grid size-12 place-items-center rounded-full bg-warning/15 text-warning">
          <ShieldAlert className="size-6" aria-hidden />
        </div>
        <h1 className="text-2xl font-bold">{t('mfaPromptTitle')}</h1>
        <p className="text-sm text-ink-muted">
          {code === 'MFA_SESSION_REQUIRED' ? t('mfaPromptSession') : t('mfaPromptBody')}
        </p>
        {code === 'MFA_SESSION_REQUIRED' ? (
          <Link href="/login" className={buttonClass('primary')}>
            {t('loginAgain')}
          </Link>
        ) : (
          <Link href="/account#two-step" className={buttonClass('primary')}>
            {t('mfaPromptAction')}
          </Link>
        )}
      </Card>
    </PageContainer>
  );
}

export const isMfaCode = (
  code: string | null,
): code is 'MFA_ENROLLMENT_REQUIRED' | 'MFA_SESSION_REQUIRED' =>
  code === 'MFA_ENROLLMENT_REQUIRED' || code === 'MFA_SESSION_REQUIRED';
