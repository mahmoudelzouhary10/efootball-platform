'use client';

import type { CompetitionManageResponse } from '@efp/contracts';
import { UserCog } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { Alert, Button, Card, Chip, Field, Select, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useAction } from '@/lib/use-action';

/** Competition staff: moderators and referees. Nobody on staff may take part (both directions). */
export function StaffPanel({ c }: { c: CompetitionManageResponse }) {
  const t = useTranslations('competitions.manage.staff');
  const { run, pending, error, setError } = useAction();
  const [adding, setAdding] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'referee' | 'competition_moderator'>('referee');
  const [disputes, setDisputes] = useState(false);
  const [reason, setReason] = useState('');
  const base = `/competitions/${c.slug}/staff`;

  return (
    <Card>
      <h2 className="mb-3 flex items-center justify-between gap-2 text-xl">
        <span className="flex items-center gap-2">
          <UserCog className="size-5 text-ink-muted" aria-hidden />
          {t('title')}
        </span>
        {c.canManage && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setError(null);
              setReason('');
              setAdding(true);
            }}
          >
            {t('appoint')}
          </Button>
        )}
      </h2>
      {c.staff.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {c.staff.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="text-sm font-medium" dir="ltr">
                  @{s.username}
                </p>
                <div className="mt-1 flex gap-1.5">
                  <Chip tone={s.role === 'referee' ? 'gold' : 'neutral'}>
                    {t(`roles.${s.role}`)}
                  </Chip>
                  {s.canDecideDisputes && <Chip>{t('decidesDisputes')}</Chip>}
                </div>
              </div>
              {c.canManage && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setError(null);
                    setReason('');
                    setRevoking(s.id);
                  }}
                >
                  {t('revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-muted">{t('conflictNote')}</p>

      <ConfirmDialog
        open={adding}
        title={t('appointTitle')}
        confirmLabel={t('appoint')}
        loading={pending === 'appoint'}
        error={error}
        onClose={() => setAdding(false)}
        onConfirm={async () => {
          const ok = await run('appoint', () =>
            apiPost(base, {
              username: username.trim(),
              role,
              canDecideDisputes: role === 'referee' && disputes,
              reason: reason.trim(),
            }),
          );
          if (ok) {
            setAdding(false);
            setUsername('');
          }
        }}
      >
        <div className="flex flex-col gap-3">
          <Field
            id="staff-username"
            label={t('username')}
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Select
            id="staff-role"
            label={t('role')}
            value={role}
            onChange={(e) => setRole(e.target.value as typeof role)}
          >
            <option value="referee">{t('roles.referee')}</option>
            <option value="competition_moderator">{t('roles.competition_moderator')}</option>
          </Select>
          {role === 'referee' && (
            <Select
              id="staff-disputes"
              label={t('disputes')}
              value={disputes ? 'yes' : 'no'}
              onChange={(e) => setDisputes(e.target.value === 'yes')}
            >
              <option value="no">{t('disputesNo')}</option>
              <option value="yes">{t('disputesYes')}</option>
            </Select>
          )}
          <TextArea
            id="staff-reason"
            label={t('reason')}
            rows={2}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={!!revoking}
        title={t('revokeTitle')}
        body={t('revokeBody')}
        confirmLabel={t('revoke')}
        tone="danger"
        loading={pending === 'revoke'}
        error={error}
        onClose={() => setRevoking(null)}
        onConfirm={async () => {
          if (
            await run('revoke', () =>
              apiPost(`${base}/${revoking}/revoke`, { reason: reason.trim() }),
            )
          )
            setRevoking(null);
        }}
      >
        <TextArea
          id="revoke-reason"
          label={t('reason')}
          rows={2}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
      {error && !adding && !revoking && (
        <div className="mt-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
    </Card>
  );
}
