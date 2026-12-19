import type { AdminOverviewResponse, SystemHealthResponse } from '@efp/contracts';
import {
  Activity,
  ClipboardCheck,
  KeyRound,
  LifeBuoy,
  Scale,
  Shield,
  ShieldCheck,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react';
import { getTranslations } from '@/lib/copy';
import { notFound } from 'next/navigation';
import { isMfaCode, MfaGate } from '@/components/admin/mfa-gate';
import { buttonClass, Card, cx, PageContainer } from '@/components/ui';
import Link from 'next/link';
import { getCurrentUser, isStaff, serverGet } from '@/lib/session';

export async function generateMetadata() {
  const t = await getTranslations('admin');
  return { title: t('title') };
}

export default async function AdminPage() {
  // Non-staff get a plain 404: the admin area isn't advertised. The API enforces permissions.
  const user = await getCurrentUser();
  if (!isStaff(user)) notFound();
  const res = await serverGet<AdminOverviewResponse>('/admin/overview');
  if (!res.ok && isMfaCode(res.code)) return <MfaGate code={res.code} />;
  if (!res.ok) notFound();
  const canManageStaff = !!user?.roles.some((r) => r === 'owner' || r === 'admin');
  const health = canManageStaff
    ? await serverGet<SystemHealthResponse>('/admin/system-health')
    : null;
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

      <Card className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="grid size-12 place-items-center rounded-full bg-surface-3 text-ink-muted">
            <ShieldCheck className="size-6" aria-hidden />
          </div>
          <div>
            <p className="font-semibold">{t('gameIdReview')}</p>
            <p className="text-sm text-ink-muted">{t('gameIdReviewBody')}</p>
          </div>
        </div>
        <Link href="/admin/game-id" className={buttonClass('secondary')}>
          {t('gameIdReview')}
        </Link>
      </Card>

      <Card className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="grid size-12 place-items-center rounded-full bg-surface-3 text-ink-muted">
            <Trophy className="size-6" aria-hidden />
          </div>
          <div>
            <p className="font-semibold">{t('organizers')}</p>
            <p className="text-sm text-ink-muted">{t('organizersBody')}</p>
          </div>
        </div>
        <Link href="/admin/organizers" className={buttonClass('secondary')}>
          {t('organizers')}
        </Link>
      </Card>

      <Card className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="grid size-12 place-items-center rounded-full bg-surface-3 text-ink-muted">
            <Scale className="size-6" aria-hidden />
          </div>
          <div>
            <p className="font-semibold">{t('competitionDecisions')}</p>
            <p className="text-sm text-ink-muted">{t('competitionDecisionsBody')}</p>
          </div>
        </div>
        <Link href="/admin/competitions" className={buttonClass('secondary')}>
          {t('competitionDecisions')}
        </Link>
      </Card>

      {canManageStaff && (
        <Card className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="grid size-12 place-items-center rounded-full bg-surface-3 text-ink-muted">
              <LifeBuoy className="size-6" aria-hidden />
            </div>
            <div>
              <p className="font-semibold">{t('mfaResets')}</p>
              <p className="text-sm text-ink-muted">{t('mfaResetsBody')}</p>
            </div>
          </div>
          <Link href="/admin/mfa-resets" className={buttonClass('secondary')}>
            {t('mfaResets')}
          </Link>
        </Card>
      )}

      {health?.ok && <HealthCard health={health.data} />}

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

async function HealthCard({ health }: { health: SystemHealthResponse }) {
  const t = await getTranslations('health');
  const a = health.auditAnchor;
  return (
    <Card className="mt-4">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
        <Activity className="size-5 text-ink-faint" aria-hidden />
        {t('title')}
      </h2>
      {health.ok ? (
        <p className="text-sm text-success">{t('allGood')}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm text-warning">
          {health.problems.map((p) => (
            <li key={p}>
              {t.has(`problems.${p}`) ? t(`problems.${p}` as 'problems.failed_jobs') : p}
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">{t('anchor')}</dt>
          <dd className="mt-1">
            {a
              ? `${t('anchorLine', { day: a.day, count: a.seq })} · ${t(a.emailState)}`
              : t('anchorNone')}
          </dd>
        </div>
        {health.queues
          .filter((q) => q.failed > 0 || q.deadLetter > 0)
          .map((q) => (
            <div key={q.queue}>
              <dd className="text-warning">
                {t('failedJobs', { queue: q.queue, failed: q.failed, dead: q.deadLetter })}
              </dd>
            </div>
          ))}
      </dl>
    </Card>
  );
}
