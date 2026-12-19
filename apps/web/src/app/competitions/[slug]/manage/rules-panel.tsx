'use client';

import type { CompetitionManageResponse } from '@efp/contracts';
import { ScrollText } from 'lucide-react';
import { useState } from 'react';
import {
  FormatFields,
  MatchRuleFields,
  RegistrationFields,
  rulesFrom,
  rulesInput,
  type FieldErrors,
  type RulesState,
} from '@/components/competition/rules-form';
import { ConfirmDialog } from '@/components/dialog';
import { Alert, Button, Card, Chip, Field, Select, TextArea } from '@/components/ui';
import { ApiError, apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useAction } from '@/lib/use-action';

const FROZEN_FROM = [
  'registration_open',
  'registration_closed',
  'entry_check_in',
  'seeding',
  'drawn',
  'in_progress',
];

/**
 * Rule versions. Before registration opens, any change is a new version. After that the critical
 * rules are frozen: they change only through a rule exception, decided independently, with every
 * entrant notified before it applies. Description, prize and contact stay editable.
 */
export function RulesPanel({ c }: { c: CompetitionManageResponse }) {
  const t = useTranslations('competitions.manage.rules');
  const { run, pending, error } = useAction();
  const frozen = FROZEN_FROM.includes(c.status);
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<'version' | 'exception'>('version');
  const [s, setS] = useState<RulesState>(() => rulesFrom(c.rules.rules));
  const [changelog, setChangelog] = useState('');
  const [reason, setReason] = useState('');
  const [rounds, setRounds] = useState('');
  const [participants, setParticipants] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const [wdReason, setWdReason] = useState('');
  const set = (patch: Partial<RulesState>) => setS((x) => ({ ...x, ...patch }));
  const base = `/competitions/${c.slug}`;
  const open = c.ruleExceptions.filter(
    (x) => x.status === 'pending' || (x.status === 'approved' && !x.appliedAt),
  );

  async function submit() {
    setErrors({});
    const rules = rulesInput(s, c.entryType);
    const ok = await run('submit', async () => {
      try {
        if (mode === 'version') {
          await apiPost(`${base}/rules`, {
            baseVersionNo: c.rules.versionNo,
            rules,
            changelog: changelog.trim(),
          });
        } else {
          await apiPost(`${base}/rule-exceptions`, {
            baseVersionNo: c.rules.versionNo,
            rules,
            changelog: changelog.trim(),
            reason: reason.trim(),
            affectedRounds: rounds.trim(),
            affectedParticipants: participants.trim(),
          });
        }
      } catch (err) {
        if (err instanceof ApiError) {
          setErrors(err.fieldErrors);
          if (err.code === 'RULES_FROZEN') setMode('exception');
        }
        throw err;
      }
    });
    if (ok) {
      setEditing(false);
      setChangelog('');
    }
  }

  return (
    <Card>
      <h2 className="mb-3 flex items-center justify-between gap-2 text-xl">
        <span className="flex items-center gap-2">
          <ScrollText className="size-5 text-ink-muted" aria-hidden />
          {t('title', { version: c.rules.versionNo })}
        </span>
        {c.canManage && !editing && !['completed', 'archived', 'cancelled'].includes(c.status) && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setS(rulesFrom(c.rules.rules));
              setEditing(true);
            }}
          >
            {t('change')}
          </Button>
        )}
      </h2>
      <p className="text-sm text-ink-muted">{frozen ? t('frozen') : t('open')}</p>

      {open.map((x) => (
        <div key={x.id} className="mt-3 rounded-[var(--radius-control)] bg-surface-2 p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {t('exception', { from: x.fromVersion, to: x.toVersion })}
            <Chip tone={x.status === 'pending' ? 'amber' : 'blue'}>
              {t(`exceptionStatus.${x.status}`)}
            </Chip>
          </p>
          <p className="mt-1" dir="auto">
            {x.changelog}
          </p>
          {x.status === 'approved' && (
            <p className="mt-1 text-xs text-ink-muted">
              {t('notices', {
                accepted: x.notices.accepted,
                queued: x.notices.queued,
                failed: x.notices.failed,
              })}
            </p>
          )}
          {x.status === 'pending' && c.canManage && (
            <Button
              className="mt-2"
              size="sm"
              variant="ghost"
              onClick={() => {
                setWdReason('');
                setWithdrawing(x.id);
              }}
            >
              {t('withdraw')}
            </Button>
          )}
        </div>
      ))}

      <ol className="mt-3 flex flex-col gap-1.5 text-sm">
        {[...c.ruleHistory]
          .reverse()
          .slice(0, 5)
          .map((v) => (
            <li key={v.versionNo} className="flex flex-wrap gap-x-2">
              <span className="font-medium">v{v.versionNo}</span>
              {v.critical && <span className="text-warning">{t('critical')}</span>}
              {v.changelog && (
                <span dir="auto" className="text-ink-muted">
                  {v.changelog}
                </span>
              )}
            </li>
          ))}
      </ol>

      <ConfirmDialog
        open={!!withdrawing}
        title={t('withdrawTitle')}
        confirmLabel={t('withdraw')}
        loading={pending === 'withdraw'}
        error={error}
        onClose={() => setWithdrawing(null)}
        onConfirm={async () => {
          const ok = await run('withdraw', () =>
            apiPost(`${base}/rule-exceptions/${withdrawing}/withdraw`, { reason: wdReason.trim() }),
          );
          if (ok) setWithdrawing(null);
        }}
      >
        <TextArea
          id="wd-reason"
          label={t('reason')}
          rows={2}
          value={wdReason}
          maxLength={500}
          onChange={(e) => setWdReason(e.target.value)}
        />
      </ConfirmDialog>

      {editing && (
        <div className="mt-5 flex flex-col gap-5 border-t border-line pt-5">
          {frozen && (
            <Select
              id="rules-mode"
              label={t('kind')}
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="version">{t('kindVersion')}</option>
              <option value="exception">{t('kindException')}</option>
            </Select>
          )}
          <FormatFields s={s} set={set} entryType={c.entryType} errors={errors} />
          <RegistrationFields s={s} set={set} />
          <MatchRuleFields s={s} set={set} errors={errors} />
          <TextArea
            id="changelog"
            label={t('changelog')}
            hint={t('changelogHint')}
            rows={2}
            value={changelog}
            maxLength={500}
            onChange={(e) => setChangelog(e.target.value)}
          />
          {mode === 'exception' && (
            <>
              <TextArea
                id="exc-reason"
                label={t('reason')}
                rows={2}
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
              <Field
                id="exc-rounds"
                label={t('affectedRounds')}
                value={rounds}
                maxLength={1000}
                onChange={(e) => setRounds(e.target.value)}
              />
              <Field
                id="exc-people"
                label={t('affectedParticipants')}
                value={participants}
                maxLength={1000}
                onChange={(e) => setParticipants(e.target.value)}
              />
              <Alert tone="info">{t('exceptionNote')}</Alert>
            </>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button loading={pending === 'submit'} onClick={submit}>
              {mode === 'version' ? t('saveVersion') : t('requestException')}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              {t('discard')}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
