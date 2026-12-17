import {
  ROLE_LABELS,
  type MfaStatusResponse,
  type MyMfaResetResponse,
  type PlatformRoleName,
  type SessionsResponse,
} from '@efp/contracts';
import { getTranslations } from '@/lib/copy';
import { getFormatter } from '@/lib/time-server';
import { buttonClass, Card } from '@/components/ui';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser, serverGetOr404 } from '@/lib/session';
import { SessionList } from './session-list';
import { OpenResetBanner } from './open-reset-banner';
import { TwoStepSection } from './two-step';
import { ChangePasswordForm, ResendVerification, SessionActions } from './account-actions';

export async function generateMetadata() {
  const t = await getTranslations('account');
  return { title: t('title') };
}

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) return redirect('/login');

  const [t, tSecurity, tSessions, format, mfa, sessions, reset] = await Promise.all([
    getTranslations('account'),
    getTranslations('security'),
    getTranslations('sessionsList'),
    getFormatter(),
    serverGetOr404<MfaStatusResponse>('/auth/mfa'),
    serverGetOr404<SessionsResponse>('/auth/sessions'),
    serverGetOr404<MyMfaResetResponse>('/me/mfa-reset'),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-3xl font-bold">{t('title')}</h1>

      {!user.emailVerified && <ResendVerification />}

      {reset.request && <OpenResetBanner request={reset.request} />}

      <Card>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-muted">{t('username')}</dt>
            <dd className="mt-1 font-semibold" dir="ltr">
              {user.username}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">{t('email')}</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              <span dir="ltr">{user.email}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  user.emailVerified ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'
                }`}
              >
                {user.emailVerified ? t('verified') : t('notVerified')}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">{t('memberSince')}</dt>
            <dd className="mt-1">
              {format.dateTime(new Date(user.createdAt), { dateStyle: 'long' })}
            </dd>
          </div>
          {user.roles.length > 0 && (
            <div>
              <dt className="text-xs text-ink-muted">{t('roles')}</dt>
              <dd className="mt-1">
                {user.roles.map((r) => ROLE_LABELS[r as PlatformRoleName] ?? r).join(', ')}
              </dd>
            </div>
          )}
        </dl>
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-bold" id="two-step">
          {tSecurity('title')}
        </h2>
        <TwoStepSection status={mfa} />
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-bold">{t('changePassword')}</h2>
        <ChangePasswordForm />
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-bold">{tSessions('title')}</h2>
        <SessionList items={sessions.items} />
        <div className="mt-4 border-t border-line pt-4">
          <SessionActions />
        </div>
      </Card>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">{t('installTitle')}</p>
          <p className="text-sm text-ink-muted">{t('installBody')}</p>
        </div>
        <Link href="/install" className={buttonClass('secondary')}>
          {t('installCta')}
        </Link>
      </Card>
    </div>
  );
}
