import type { AdminOverviewResponse } from '@efp/contracts';
import { ClipboardCheck, KeyRound, Shield, UserRound, Users } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { buttonClass, Card, cx, PageContainer } from '@/components/ui';
import { Link } from '@/i18n/routing';
import { getCurrentUser, isStaff, serverGet } from '@/lib/session';

export async function generateMetadata() {
  const t = await getTranslations('admin');
  return { title: t('title') };
}

export default async function AdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Non-staff get a plain 404: the admin area isn't advertised. The API enforces permissions.
  const user = await getCurrentUser();
  if (!isStaff(user)) notFound();
  const res = await serverGet<AdminOverviewResponse>('/admin/overview');
  if (!res.ok && isMfaCode(res.code)) return <MfaGate code={res.code} />;
  if (!res.ok) notFound();
  const canManageStaff = !!user?.roles.some((r) => r === 'owner' || r === 'admin');
  const o = res.data;
  const [t, tStaff] = await Promise.all([getTranslations('admin'), getTranslations('staff')]);

  const stats = [
    { label: t('users'), value: o.users, icon: UserRound },
    { label: t('players'), value: o.players, icon: Users },
    { label: t('clans'), value: o.activeClans, icon: Shield },
  ];

  return (
    <PageContainer>
      <h1 className="text-3xl font-bold sm:text-4xl">{t('title')}</h1>

      {/* The queue is the reason admins come here, so it leads. */}
      <Card
        className={cx(
          'mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
          o.pendingClanApplications > 0 && 'border-accent/50 shadow-[var(--shadow-glow)]',
        )}
      >
        <div className="flex items-center gap-4">
          <div className="grid size-12 place-items-center rounded-full bg-accent/15 text-accent">
            <ClipboardCheck className="size-6" aria-hidden />
          </div>
          <div>
            <p className="font-display text-4xl font-bold tabular">{o.pendingClanApplications}</p>
            <p className="text-sm text-ink-muted">{t('pending')}</p>
          </div>
        </div>
        <Link
          href="/admin/clan-applications"
          className={buttonClass(o.pendingClanApplications > 0 ? 'primary' : 'secondary')}
        >
          {t('openQueue')}
        </Link>
      </Card>

      {canManageStaff && (
        <Card className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="grid size-12 place-items-center rounded-full bg-surface-3 text-ink-muted">
              <KeyRound className="size-6" aria-hidden />
            </div>
            <div>
              <p className="font-semibold">{tStaff('nav')}</p>
              <p className="text-sm text-ink-muted">{tStaff('navDescription')}</p>
            </div>
          </div>
          <Link href="/admin/staff" className={buttonClass('secondary')}>
            {tStaff('nav')}
          </Link>
        </Card>
      )}

      <h2 className="mb-3 mt-10 text-lg font-semibold">{t('overviewTitle')}</h2>
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="flex items-center gap-4 bg-surface p-5">
            <s.icon className="size-5 text-ink-faint" aria-hidden />
            <div>
              <dt className="text-sm text-ink-muted">{s.label}</dt>
              <dd className="font-display text-2xl font-semibold tabular">{s.value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </PageContainer>
  );
}
