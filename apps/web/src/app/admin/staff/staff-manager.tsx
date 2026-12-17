'use client';

import {
  REASON_MAX,
  REASON_MIN,
  ROLE_LABELS,
  type GrantableRole,
  type PlatformRoleName,
  type RoleGrantResponse,
  type StaffResponse,
} from '@efp/contracts';
import { Clock, ShieldCheck, ShieldOff, UserPlus } from 'lucide-react';
import { useTranslations } from '@/lib/copy';
import { useFormatter } from '@/components/time-zone';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Alert, Button, Card, Chip, EmptyState, Field, Select, TextArea } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { isolate } from '@/lib/bidi';
import { useErrorText } from '@/lib/use-error-text';

type Dialog =
  | { kind: 'revoke'; username: string; role: PlatformRoleName }
  | { kind: 'cancel'; id: string; username: string }
  | null;

export function StaffManager({
  data,
  isOwner,
  me,
}: {
  data: StaffResponse;
  isOwner: boolean;
  me: string;
}) {
  const t = useTranslations('staff');
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  async function confirmDialog() {
    if (!dialog) return;
    setPending('dialog');
    setDialogError(null);
    try {
      if (dialog.kind === 'revoke') {
        await withStepUp(() =>
          apiPost(`/admin/staff/${dialog.username}/roles/${dialog.role}/revoke`, { reason }),
        );
      } else {
        await withStepUp(() => apiPost(`/admin/staff/pending/${dialog.id}/cancel`, { reason }));
      }
      setDialog(null);
      setReason('');
      router.refresh();
    } catch (err) {
      setDialogError(errorText.message(err));
    } finally {
      setPending(null);
    }
  }

  const reasonField = (
    <TextArea
      id="dialog-reason"
      label={t('reason')}
      hint={t('reasonHint')}
      value={reason}
      onChange={(e) => setReason(e.target.value)}
      minLength={REASON_MIN}
      maxLength={REASON_MAX}
      rows={3}
      required
    />
  );

  return (
    <div className="mt-8 flex flex-col gap-6">
      {stepUpDialog}
      {notice && <Alert tone="success">{notice}</Alert>}

      <Card>
        <h2 className="mb-4 text-lg font-semibold">{t('members')}</h2>
        {data.staff.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('noStaff')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {data.staff.map((s) => (
              <li
                key={s.userId}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium" dir="ltr">
                    {s.username}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {s.roles.map((r) => (
                      <Chip key={r} tone={r === 'owner' ? 'gold' : 'blue'}>
                        {ROLE_LABELS[r]}
                      </Chip>
                    ))}
                    {s.mfaEnabled ? (
                      <Chip tone="green" icon={<ShieldCheck className="size-3.5" aria-hidden />}>
                        {t('mfaOn')}
                      </Chip>
                    ) : (
                      <Chip tone="amber" icon={<ShieldOff className="size-3.5" aria-hidden />}>
                        {t('mfaOff')}
                      </Chip>
                    )}
                  </div>
                </div>
                {s.username !== me && (
                  <div className="flex flex-wrap gap-2">
                    {s.roles
                      .filter((r) => r !== 'owner' && (r === 'moderator' || isOwner))
                      .map((r) => (
                        <Button
                          key={r}
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setReason('');
                            setDialogError(null);
                            setDialog({ kind: 'revoke', username: s.username, role: r });
                          }}
                        >
                          {t('revoke', { role: ROLE_LABELS[r] })}
                        </Button>
                      ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-semibold">{t('pending')}</h2>
        {data.pending.length === 0 ? (
          <EmptyState icon={<Clock className="size-6" aria-hidden />} title={t('noPending')} />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {data.pending.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    <span dir="ltr">{p.username}</span> → {ROLE_LABELS[p.role]}
                  </p>
                  <p className="text-sm text-warning">
                    {t('activatesAt', { date: when(p.effectiveAt) })}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {t('requestedBy', { name: isolate(p.requestedBy) })}
                  </p>
                  <p dir="auto" className="mt-1 text-sm text-ink-muted">
                    {p.reason}
                  </p>
                </div>
                {isOwner && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setReason('');
                      setDialogError(null);
                      setDialog({ kind: 'cancel', id: p.id, username: p.username });
                    }}
                  >
                    {t('cancel')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <GrantForm
        isOwner={isOwner}
        withStepUp={withStepUp}
        onDone={(message) => {
          setNotice(message);
          router.refresh();
        }}
      />

      {isOwner && <EmergencyToken withStepUp={withStepUp} />}

      <ConfirmDialog
        open={dialog !== null}
        title={
          dialog?.kind === 'revoke'
            ? t('revokeTitle', { role: ROLE_LABELS[dialog.role], name: isolate(dialog.username) })
            : t('cancelTitle')
        }
        body={dialog?.kind === 'revoke' ? t('revokeBody') : undefined}
        confirmLabel={
          dialog?.kind === 'revoke' ? t('revoke', { role: ROLE_LABELS[dialog.role] }) : t('cancel')
        }
        tone="danger"
        loading={pending === 'dialog'}
        error={dialogError}
        onConfirm={confirmDialog}
        onClose={() => setDialog(null)}
      >
        {dialog && reasonField}
      </ConfirmDialog>
    </div>
  );
}

function GrantForm({
  isOwner,
  withStepUp,
  onDone,
}: {
  isOwner: boolean;
  withStepUp: <T>(fn: () => Promise<T>) => Promise<T>;
  onDone: (message: string) => void;
}) {
  const t = useTranslations('staff');
  const format = useFormatter();
  const errorText = useErrorText();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setPending(true);
    setError(null);
    setFields({});
    try {
      const res = await withStepUp(() =>
        apiPost<RoleGrantResponse>('/admin/staff/roles', {
          username: String(form.get('username') ?? '').trim(),
          role: String(form.get('role') ?? '') as GrantableRole,
          reason: String(form.get('reason') ?? ''),
        }),
      );
      formEl.reset();
      onDone(
        res.status === 'pending'
          ? t('pendingCreated', {
              date: format.dateTime(new Date(res.change.effectiveAt), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })
          : t('granted'),
      );
    } catch (err) {
      const f = errorText.fields(err);
      if (Object.keys(f).length) setFields(f);
      else setError(errorText.message(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
        <UserPlus className="size-5 text-ink-faint" aria-hidden />
        {t('grantTitle')}
      </h2>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="grant-username"
            name="username"
            label={t('username')}
            dir="ltr"
            required
            maxLength={20}
            error={fields.username}
          />
          <Select
            id="grant-role"
            name="role"
            label={t('role')}
            defaultValue="moderator"
            hint={isOwner ? undefined : t('adminOwnerOnly')}
          >
            <option value="moderator">{ROLE_LABELS.moderator}</option>
            {isOwner && <option value="admin">{ROLE_LABELS.admin}</option>}
          </Select>
        </div>
        <TextArea
          id="grant-reason"
          name="reason"
          label={t('reason')}
          hint={t('reasonHint')}
          minLength={REASON_MIN}
          maxLength={REASON_MAX}
          rows={3}
          required
          error={fields.reason}
        />
        <div>
          <Button type="submit" loading={pending}>
            {t('grant')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function EmergencyToken({ withStepUp }: { withStepUp: <T>(fn: () => Promise<T>) => Promise<T> }) {
  const t = useTranslations('staff');
  const errorText = useErrorText();
  const [token, setToken] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setPending(true);
    setError(null);
    try {
      const res = await withStepUp(() =>
        apiPost<{ token: string }>('/admin/owner/emergency-token'),
      );
      setToken(res.token);
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-2 text-lg font-semibold">{t('emergencyTitle')}</h2>
      <p className="mb-4 text-sm text-ink-muted">{t('emergencyIntro')}</p>
      {error && <Alert tone="error">{error}</Alert>}
      {token ? (
        <div className="flex flex-col gap-2">
          <Alert tone="warning">{t('emergencyShown')}</Alert>
          <p
            className="break-all rounded-[var(--radius-control)] border border-line bg-surface-2 p-3 font-mono text-sm"
            dir="ltr"
          >
            {token}
          </p>
        </div>
      ) : (
        <Button variant="secondary" onClick={create} loading={pending}>
          {t('emergencyCreate')}
        </Button>
      )}
    </Card>
  );
}
