'use client';

import type {
  CompetitionManageResponse,
  CompetitionPreviewResponse,
  CreateCompetitionInput,
  OrganizerTier,
} from '@efp/contracts';
import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  DEFAULT_RULES,
  FormatFields,
  MatchRuleFields,
  RegistrationFields,
  rulesInput,
  type FieldErrors,
  type RulesState,
} from '@/components/competition/rules-form';
import { Alert, Button, Card, Field, Select, cx } from '@/components/ui';
import { ApiError, apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { useErrorText } from '@/lib/use-error-text';
import { zoneLabel } from '@/lib/time';
import { fromLocalInput, toLocalInput } from '@/lib/local-input';

const STEPS = ['basics', 'format', 'dates', 'match', 'review'] as const;

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function CompetitionWizard({ tier, zone }: { tier: OrganizerTier; zone: string }) {
  const t = useTranslations('competitions.wizard');
  const te = useTranslations('errors');
  const router = useRouter();
  const errorText = useErrorText();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [entryType, setEntryType] = useState<'individual' | 'clan'>('individual');
  const [visibility, setVisibility] = useState<'public' | 'unlisted'>('public');
  const [isOfficial, setOfficial] = useState(false);
  const [requiresVerified, setRequiresVerified] = useState(false);
  const [timezone, setTimezone] = useState(zone === 'UTC' ? 'Africa/Cairo' : zone);
  const start = useMemo(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 24);
    return d;
  }, []);
  const [opensAt, setOpensAt] = useState(toLocalInput(start));
  const [closesAt, setClosesAt] = useState(
    toLocalInput(new Date(start.getTime() + 7 * 86_400_000)),
  );
  const [rosterLockAt, setRosterLockAt] = useState(
    toLocalInput(new Date(start.getTime() + 8 * 86_400_000)),
  );
  const [checkInOpensAt, setCheckInOpensAt] = useState(
    toLocalInput(new Date(start.getTime() + 8 * 86_400_000)),
  );
  const [checkInClosesAt, setCheckInClosesAt] = useState(
    toLocalInput(new Date(start.getTime() + 8 * 86_400_000 + 2 * 3_600_000)),
  );
  const [rules, setRules] = useState<RulesState>(DEFAULT_RULES);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CompetitionPreviewResponse | null>(null);
  const [pending, setPending] = useState<'preview' | 'create' | null>(null);
  const zones = useMemo(() => {
    try {
      return Intl.supportedValuesOf('timeZone');
    } catch {
      return [timezone];
    }
  }, [timezone]);
  const set = (patch: Partial<RulesState>) => setRules((r) => ({ ...r, ...patch }));

  const input = (): CreateCompetitionInput => ({
    name: name.trim(),
    slug: slug.trim(),
    entryType,
    visibility,
    isOfficial,
    isRated: false,
    requiresVerifiedGameId: requiresVerified,
    timezone,
    registrationOpensAt: fromLocalInput(opensAt),
    registrationClosesAt: fromLocalInput(closesAt),
    rosterLockAt:
      entryType === 'clan' && rules.rosterLock === 'scheduled'
        ? fromLocalInput(rosterLockAt)
        : null,
    entryCheckInOpensAt: rules.entryCheckIn ? fromLocalInput(checkInOpensAt) : null,
    entryCheckInClosesAt: rules.entryCheckIn ? fromLocalInput(checkInClosesAt) : null,
    rules: rulesInput(rules, entryType),
  });

  async function check() {
    setPending('preview');
    setFormError(null);
    setErrors({});
    try {
      setPreview(await apiPost<CompetitionPreviewResponse>('/competitions/preview', input()));
    } catch (err) {
      setPreview(null);
      setFormError(errorText.message(err));
      if (err instanceof ApiError) setErrors(err.fieldErrors);
    } finally {
      setPending(null);
    }
  }

  async function create() {
    setPending('create');
    setFormError(null);
    try {
      const c = await apiPost<CompetitionManageResponse>('/competitions', input());
      router.push(`/competitions/${c.slug}/manage`);
    } catch (err) {
      setFormError(errorText.message(err));
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      setPending(null);
    }
  }

  const go = (to: number) => {
    setStep(to);
    if (STEPS[to] === 'review') void check();
    window.scrollTo({ top: 0 });
  };
  const fieldErr = (k: string) =>
    errors[k]?.map((m) => (te.has(`field.${m}`) ? te(`field.${m}`) : m)).join(' ');
  const errorList = Object.entries(errors);

  return (
    <div className="mt-6">
      <ol className="mb-5 flex gap-1 overflow-x-auto" aria-label={t('steps')}>
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              onClick={() => (i < step ? go(i) : undefined)}
              aria-current={i === step ? 'step' : undefined}
              disabled={i > step}
              className={cx(
                'flex w-full min-w-20 flex-col gap-1 rounded-[var(--radius-control)] px-2 py-2 text-start text-xs',
                i === step ? 'bg-surface-2 text-ink' : 'text-ink-muted',
              )}
            >
              <span className={cx('h-1 rounded-full', i <= step ? 'bg-chalk' : 'bg-surface-3')} />
              <span className="flex items-center gap-1">
                {i < step && <Check className="size-3" aria-hidden />}
                {t(`step.${s}`)}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <Card>
        <h2 className="mb-4 text-2xl">{t(`step.${STEPS[step]}`)}</h2>
        {STEPS[step] === 'basics' && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field
                id="name"
                label={t('name')}
                dir="auto"
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                error={fieldErr('name')}
              />
            </div>
            <div className="sm:col-span-2">
              <Field
                id="slug"
                label={t('slug')}
                hint={t('slugHint', { slug: slug || 'your-competition' })}
                dir="ltr"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                error={fieldErr('slug')}
              />
            </div>
            <Select
              id="entry-type"
              label={t('entryType')}
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as 'individual' | 'clan')}
            >
              <option value="individual">{t('individual')}</option>
              <option value="clan">{t('clan')}</option>
            </Select>
            <Select
              id="visibility"
              label={t('visibility')}
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'public' | 'unlisted')}
              error={fieldErr('visibility')}
            >
              <option value="public">{t('public')}</option>
              <option value="unlisted">{t('unlisted')}</option>
            </Select>
            <Select
              id="verified"
              label={t('verified')}
              value={requiresVerified ? 'yes' : 'no'}
              onChange={(e) => setRequiresVerified(e.target.value === 'yes')}
            >
              <option value="no">{t('verifiedNo')}</option>
              <option value="yes">{t('verifiedYes')}</option>
            </Select>
            {tier === 'official' && (
              <Select
                id="official"
                label={t('official')}
                value={isOfficial ? 'yes' : 'no'}
                onChange={(e) => setOfficial(e.target.value === 'yes')}
              >
                <option value="no">{t('officialNo')}</option>
                <option value="yes">{t('officialYes')}</option>
              </Select>
            )}
          </div>
        )}

        {STEPS[step] === 'format' && (
          <FormatFields s={rules} set={set} entryType={entryType} errors={errors} />
        )}

        {STEPS[step] === 'dates' && (
          <div className="flex flex-col gap-5">
            <RegistrationFields s={rules} set={set} />
            <p className="text-sm text-ink-muted">
              {t('datesNote', {
                zone: zoneLabel(Intl.DateTimeFormat().resolvedOptions().timeZone),
              })}
            </p>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
              <Field
                id="opens"
                type="datetime-local"
                label={t('opens')}
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
                error={fieldErr('registrationOpensAt')}
              />
              <Field
                id="closes"
                type="datetime-local"
                label={t('closes')}
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                error={fieldErr('registrationClosesAt')}
              />
              {entryType === 'clan' && rules.rosterLock === 'scheduled' && (
                <Field
                  id="roster-lock-at"
                  type="datetime-local"
                  label={t('rosterLockAt')}
                  value={rosterLockAt}
                  onChange={(e) => setRosterLockAt(e.target.value)}
                  error={fieldErr('rosterLockAt')}
                />
              )}
              {rules.entryCheckIn && (
                <>
                  <Field
                    id="checkin-opens"
                    type="datetime-local"
                    label={t('checkInOpens')}
                    value={checkInOpensAt}
                    onChange={(e) => setCheckInOpensAt(e.target.value)}
                    error={fieldErr('entryCheckInOpensAt')}
                  />
                  <Field
                    id="checkin-closes"
                    type="datetime-local"
                    label={t('checkInCloses')}
                    value={checkInClosesAt}
                    onChange={(e) => setCheckInClosesAt(e.target.value)}
                    error={fieldErr('entryCheckInClosesAt')}
                  />
                </>
              )}
              <Select
                id="timezone"
                label={t('homeZone')}
                hint={t('homeZoneHint')}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        )}

        {STEPS[step] === 'match' && <MatchRuleFields s={rules} set={set} errors={errors} />}

        {STEPS[step] === 'review' && (
          <div className="flex flex-col gap-4" aria-live="polite">
            {pending === 'preview' && <p className="text-sm text-ink-muted">{t('checking')}</p>}
            {preview && (
              <>
                <Alert tone="success">{t('looksGood')}</Alert>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(
                    [
                      ['rounds', preview.projection.rounds],
                      ['fixtures', preview.projection.fixtures],
                      ['games', preview.projection.games],
                      ['perEntry', preview.projection.maxFixturesPerEntry],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="rounded-[var(--radius-control)] bg-surface-2 p-3">
                      <dt className="text-xs text-ink-muted">{t(`projection.${k}`)}</dt>
                      <dd className="score text-3xl">{v}</dd>
                    </div>
                  ))}
                </dl>
                {preview.capacityReview === 'required' && (
                  <Alert tone="warning">{t('capacityReview')}</Alert>
                )}
                <p className="text-sm text-ink-muted">{t('draftNote')}</p>
              </>
            )}
            {formError && (
              <Alert tone="error">
                <p>{formError}</p>
                {errorList.length > 0 && (
                  <ul className="mt-2 list-disc ps-5">
                    {errorList.map(([k, v]) => (
                      <li key={k}>
                        <span className="font-semibold">
                          {t.has(`fields.${k}`) ? t(`fields.${k}`) : k}
                        </span>
                        : {v.map((m) => (te.has(`field.${m}`) ? te(`field.${m}`) : m)).join(' ')}
                      </li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button variant="ghost" disabled={step === 0} onClick={() => go(step - 1)}>
            {t('back')}
          </Button>
          {STEPS[step] === 'review' ? (
            <Button
              loading={pending === 'create'}
              disabled={!preview || pending !== null}
              onClick={create}
            >
              {t('create')}
            </Button>
          ) : (
            <Button
              onClick={() => go(step + 1)}
              disabled={step === 0 && (!name.trim() || !slug.trim())}
            >
              {t('next')}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
