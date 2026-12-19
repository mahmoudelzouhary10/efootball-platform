'use client';

import type { ParticipationBlocker } from '@efp/contracts';
import { CircleAlert, CircleCheck, Hourglass, Zap } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { Alert, Button, buttonClass, cx, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useAction } from '@/lib/use-action';

/** Where each blocker can be fixed (the blocker itself comes from the server). */
const FIX: Partial<Record<ParticipationBlocker['code'], { href: string; key: string }>> = {
  sign_in: { href: '/login', key: 'fix.signIn' },
  verify_email: { href: '/account', key: 'fix.verifyEmail' },
  no_profile: { href: '/me/profile', key: 'fix.profile' },
  game_id_unverified: { href: '/me/game-id', key: 'fix.gameId' },
  no_clan: { href: '/clans', key: 'fix.clan' },
};

export interface PanelState {
  slug: string;
  entryType: 'individual' | 'clan';
  /** Headline and the one next step, worked out on the server from API data. */
  headline: string;
  next: string | null;
  tone: 'needs-you' | 'done' | 'waiting' | 'blocked';
  blockers: ParticipationBlocker[];
  canRegister: boolean;
  wouldWaitlist: boolean;
  manualApproval: boolean;
  canWithdraw: boolean;
  checkIn: { kind: 'individual' | 'clan'; entryId: string } | null;
  clanLink: boolean;
  signedIn: boolean;
}

export function ParticipationPanel({ s }: { s: PanelState }) {
  const t = useTranslations('competitions.panel');
  const { run, pending, error } = useAction();
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState('');
  const base = `/competitions/${s.slug}`;
  const Icon =
    s.tone === 'needs-you'
      ? Zap
      : s.tone === 'done'
        ? CircleCheck
        : s.tone === 'waiting'
          ? Hourglass
          : CircleAlert;
  const shown = s.blockers.filter((b) => b.code !== 'already_registered');

  return (
    <section
      aria-labelledby="you-heading"
      className={cx(
        'rounded-[var(--radius-card)] p-5 sm:p-6',
        s.tone === 'needs-you' ? 'bg-accent/10' : 'bg-surface',
      )}
    >
      <h2 id="you-heading" className="text-sm font-semibold text-ink-muted">
        {t('title')}
      </h2>
      <p className="mt-2 flex items-start gap-2 font-display text-xl font-bold">
        <Icon
          className={cx(
            'mt-1 size-5 shrink-0',
            s.tone === 'needs-you' && 'text-accent',
            s.tone === 'done' && 'text-success',
            s.tone === 'blocked' && 'text-warning',
            s.tone === 'waiting' && 'text-ink-muted',
          )}
          aria-hidden
        />
        <span>{s.headline}</span>
      </p>
      {s.next && <p className="mt-2 text-sm text-ink-muted">{s.next}</p>}

      {shown.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" aria-label={t('blockers')}>
          {shown.map((b) => {
            const fix = FIX[b.code];
            return (
              <li
                key={b.code}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface-2 px-3 py-2 text-sm"
              >
                <span>{b.message}</span>
                {fix && (
                  <Link href={fix.href} className="font-medium text-accent hover:underline">
                    {t(fix.key)}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!s.signedIn && (
          <Link href="/login" className={buttonClass('primary', 'md')}>
            {t('logIn')}
          </Link>
        )}
        {s.canRegister && s.entryType === 'individual' && (
          <Button
            loading={pending === 'register'}
            onClick={() => run('register', () => apiPost(`${base}/entries`))}
          >
            {s.wouldWaitlist ? t('joinWaitlist') : t('register')}
          </Button>
        )}
        {s.clanLink && (
          <Link
            href={`${base}/clan`}
            className={buttonClass(s.canRegister ? 'primary' : 'secondary', 'md')}
          >
            {s.canRegister ? t('registerClan') : t('clanEntry')}
          </Link>
        )}
        {s.checkIn && (
          <Button
            loading={pending === 'checkin'}
            onClick={() =>
              run('checkin', () =>
                apiPost(
                  s.checkIn!.kind === 'clan'
                    ? `${base}/clan-entries/${s.checkIn!.entryId}/check-in`
                    : `${base}/entries/me/check-in`,
                ),
              )
            }
          >
            {t('checkIn')}
          </Button>
        )}
        {s.canWithdraw && (
          <Button variant="ghost" onClick={() => setWithdrawing(true)}>
            {t('withdraw')}
          </Button>
        )}
      </div>
      {s.canRegister && s.manualApproval && (
        <p className="mt-2 text-xs text-ink-muted">{t('manualNote')}</p>
      )}

      <ConfirmDialog
        open={withdrawing}
        title={t('withdrawTitle')}
        body={t('withdrawBody')}
        confirmLabel={t('withdrawConfirm')}
        tone="danger"
        loading={pending === 'withdraw'}
        error={error}
        onClose={() => setWithdrawing(false)}
        onConfirm={async () => {
          const ok = await run('withdraw', () =>
            apiPost(`${base}/entries/me/withdraw`, reason.trim() ? { reason: reason.trim() } : {}),
          );
          if (ok) setWithdrawing(false);
        }}
      >
        <TextArea
          id="withdraw-reason"
          label={t('withdrawReason')}
          hint={t('withdrawHint')}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </section>
  );
}
