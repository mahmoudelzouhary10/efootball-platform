'use client';

import type { CompetitionDrawResponse, CompetitionManageResponse } from '@efp/contracts';
import { CircleAlert, OctagonAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Alert, Button, Card, Field, TextArea, cx } from '@/components/ui';
import { ApiError, apiPost } from '@/lib/api';
import { useTranslations } from '@/lib/copy';
import { fromLocalInput, toLocalInput } from '@/lib/local-input';
import { useAction } from '@/lib/use-action';

export interface Problem {
  key: string;
  text: string;
  /** Holds the next transition back. */
  blocking: boolean;
}

type C = CompetitionManageResponse;

/**
 * One next step for the current state, with what blocks it. The button is offered when the
 * state allows it; the API re-checks the time, the version and every condition.
 */
export function NextStep({
  c,
  draw,
  problems,
  isOwner,
  entries,
  dates,
}: {
  c: C;
  draw: CompetitionDrawResponse | null;
  problems: Problem[];
  isOwner: boolean;
  entries: { id: string; name: string }[];
  dates: {
    opens: string;
    closes: string;
    checkInOpens: string | null;
    checkInCloses: string | null;
    rosterLock: string | null;
  };
}) {
  const t = useTranslations('competitions.manage.next');
  const { run, pending, error, setError } = useAction();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [confirm, setConfirm] = useState<null | 'publish' | 'cancel'>(null);
  const [reason, setReason] = useState('');
  const base = `/competitions/${c.slug}`;
  const v = { version: c.version };
  const now = Date.now();
  const at = (iso: string | null) => (iso ? Date.parse(iso) : Infinity);
  const scheduledLock = c.entryType === 'clan' && c.rules.rules.roster?.lock === 'scheduled';

  let title = '';
  let body: string | null = null;
  let action: React.ReactNode = null;

  const btn = (key: string, label: string, path: string, enabled = true, payload: object = v) => (
    <Button
      disabled={!enabled}
      loading={pending === key}
      onClick={() => run(key, () => apiPost(`${base}${path}`, payload))}
    >
      {label}
    </Button>
  );

  switch (c.status) {
    case 'draft':
      title = t('draft.title');
      if (c.capacityReview === 'pending') {
        body = t('draft.review');
        if (isOwner) {
          action = (
            <Button
              loading={pending === 'capacity'}
              onClick={() =>
                run('capacity', () =>
                  withStepUp(() =>
                    apiPost(`/admin/competitions/${c.slug}/capacity-review/approve`, {
                      ruleVersionNo: c.rules.versionNo,
                      reason: t('draft.reviewReason'),
                    }),
                  ),
                )
              }
            >
              {t('draft.approveCapacity')}
            </Button>
          );
        }
      } else {
        body = t('draft.body');
        action = <Button onClick={() => setConfirm('publish')}>{t('draft.publish')}</Button>;
      }
      break;
    case 'published':
      title = t('published.title');
      body =
        now < at(c.registrationOpensAt)
          ? t('published.waiting', { date: dates.opens })
          : t('published.ready');
      action = btn(
        'open',
        t('published.open'),
        '/open-registration',
        now >= at(c.registrationOpensAt),
      );
      break;
    case 'registration_open':
      title = t('open.title', { confirmed: c.confirmedCount, capacity: c.capacity });
      body =
        now < at(c.registrationClosesAt)
          ? t('open.waiting', { date: dates.closes })
          : t('open.ready');
      action = btn(
        'close',
        t('open.close'),
        '/close-registration',
        now >= at(c.registrationClosesAt),
      );
      break;
    case 'registration_closed':
      if (c.rules.rules.entryCheckIn) {
        title = t('closed.checkInTitle');
        body =
          now < at(c.entryCheckInOpensAt)
            ? t('closed.checkInWaiting', { date: dates.checkInOpens ?? '' })
            : t('closed.checkInReady');
        action = btn(
          'checkin',
          t('closed.openCheckIn'),
          '/check-in/open',
          now >= at(c.entryCheckInOpensAt),
        );
      } else {
        title = t('closed.seedingTitle');
        body = scheduledLock
          ? t('closed.lockFirst', { date: dates.rosterLock ?? '' })
          : t('closed.seedingBody');
        action = (
          <div className="flex flex-wrap gap-2">
            {scheduledLock &&
              btn('lock', t('lockRosters'), '/lock-rosters', now >= at(c.rosterLockAt))}
            {btn('seed', t('closed.startSeeding'), '/start-seeding')}
          </div>
        );
      }
      break;
    case 'entry_check_in':
      title = t('checkIn.title');
      body =
        now < at(c.entryCheckInClosesAt)
          ? t('checkIn.waiting', { date: dates.checkInCloses ?? '' })
          : t('checkIn.ready');
      action = btn(
        'closecheckin',
        t('checkIn.close'),
        '/check-in/close',
        now >= at(c.entryCheckInClosesAt),
      );
      break;
    case 'seeding':
      title = t('seeding.title');
      body = null;
      action = (
        <SeedingPanel
          c={c}
          seedsPublished={!!draw?.seedsPublishedAt}
          entries={entries}
          scheduledLock={scheduledLock}
          lockDue={now >= at(c.rosterLockAt)}
        />
      );
      break;
    case 'drawn':
      title = t('drawn.title');
      body = t('drawn.body');
      action = <RedrawRequest slug={c.slug} hasDraw={!!draw?.stages.length} />;
      break;
    case 'in_progress':
      title = t('inPlay.title');
      body = t('inPlay.body');
      break;
    default:
      title = t('ended.title');
      body = c.cancelReason ? t('ended.cancelled', { reason: c.cancelReason }) : null;
  }

  const blocking = problems.filter((p) => p.blocking);
  const cancellable = [
    'draft',
    'published',
    'registration_open',
    'registration_closed',
    'entry_check_in',
    'seeding',
    'drawn',
  ].includes(c.status);

  return (
    <Card className={cx(blocking.length === 0 && c.status !== 'in_progress' && 'bg-accent/8')}>
      <h2 className="text-sm font-semibold text-ink-muted">{t('label')}</h2>
      <p className="mt-1 font-display text-2xl font-bold">{title}</p>
      {body && <p className="mt-1 text-sm text-ink-muted">{body}</p>}
      {problems.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" aria-label={t('problems')}>
          {problems.map((p) => (
            <li
              key={p.key}
              className="flex items-start gap-2 rounded-[var(--radius-control)] bg-surface-2 px-3 py-2 text-sm"
            >
              {p.blocking ? (
                <OctagonAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
              ) : (
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              )}
              <span>
                {p.text}
                {p.blocking && <span className="sr-only"> ({t('blocking')})</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      <div className="mt-4">{action}</div>
      {cancellable && c.canManage && (
        <div className="mt-5 border-t border-line pt-4">
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setError(null);
              setConfirm('cancel');
            }}
          >
            {t('cancel')}
          </Button>
        </div>
      )}
      {stepUpDialog}

      <ConfirmDialog
        open={confirm === 'publish'}
        title={t('draft.confirmTitle')}
        body={t('draft.confirmBody')}
        confirmLabel={t('draft.publish')}
        loading={pending === 'publish'}
        error={error}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (await run('publish', () => apiPost(`${base}/publish`, v))) setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        title={t('cancelTitle')}
        body={t('cancelBody')}
        confirmLabel={t('cancel')}
        tone="danger"
        loading={pending === 'cancel'}
        error={error}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (await run('cancel', () => apiPost(`${base}/cancel`, { ...v, reason: reason.trim() })))
            setConfirm(null);
        }}
      >
        <TextArea
          id="cancel-reason"
          label={t('reason')}
          hint={t('reasonHint')}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </Card>
  );
}

/** Seeds (manual seeding), their publication, then the draw with its round windows. */
function SeedingPanel({
  c,
  seedsPublished,
  entries,
  scheduledLock,
  lockDue,
}: {
  c: C;
  /** From the published draw view: once true the seeds are frozen and the draw can run. */
  seedsPublished: boolean;
  entries: { id: string; name: string }[];
  scheduledLock: boolean;
  lockDue: boolean;
}) {
  const t = useTranslations('competitions.manage.next');
  const { run, pending, error, setError } = useAction();
  const manual = c.rules.rules.seedingMethod === 'manual';
  const [seeds, setSeeds] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date(Date.now() + 86_400_000);
    d.setMinutes(0, 0, 0);
    return toLocalInput(d);
  });
  const [roundHours, setRoundHours] = useState(48);
  const requestKey = useMemo(() => crypto.randomUUID(), []);
  const [blockers, setBlockers] = useState<Record<string, string[]>>({});
  const names = useMemo(() => new Map(entries.map((e) => [e.id, e.name])), [entries]);
  const base = `/competitions/${c.slug}`;
  const label = (key: string) =>
    key.startsWith('entries.')
      ? (names.get(key.slice(8)) ?? key)
      : t.has(`blockers.${key}`)
        ? t(`blockers.${key}`)
        : key;

  async function runDraw() {
    setBlockers({});
    const ok = await run('draw', async () => {
      try {
        await apiPost(`${base}/draw`, {
          version: c.version,
          requestKey,
          schedule: { startsAt: fromLocalInput(startsAt), roundHours },
        });
      } catch (err) {
        if (err instanceof ApiError && err.code === 'DRAW_NOT_READY') setBlockers(err.fieldErrors);
        throw err;
      }
    });
    if (ok) setError(null);
  }

  return (
    <div className="flex flex-col gap-5">
      {scheduledLock && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button
            variant="secondary"
            size="sm"
            disabled={!lockDue}
            loading={pending === 'lock'}
            onClick={() =>
              run('lock', () => apiPost(`${base}/lock-rosters`, { version: c.version }))
            }
          >
            {t('lockRosters')}
          </Button>
          <span className="text-ink-muted">{t('seeding.lockNote')}</span>
        </div>
      )}
      {!seedsPublished && manual && (
        <div>
          <h3 className="text-lg">{t('seeding.seedsTitle')}</h3>
          <p className="mb-3 text-sm text-ink-muted">{t('seeding.seedsHint')}</p>
          <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-control)] bg-surface-2">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <label htmlFor={`seed-${e.id}`} className="min-w-0 flex-1 text-sm">
                  <bdi>{e.name}</bdi>
                </label>
                <input
                  id={`seed-${e.id}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={entries.length}
                  placeholder={t('seeding.unseeded')}
                  value={seeds[e.id] ?? ''}
                  onChange={(ev) => setSeeds((s) => ({ ...s, [e.id]: ev.target.value }))}
                  className="h-10 w-24 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-end tabular"
                />
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <TextArea
              id="seed-reason"
              label={t('reason')}
              hint={t('seeding.reasonHint')}
              rows={2}
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <Button
            className="mt-3"
            variant="secondary"
            loading={pending === 'seeds'}
            onClick={() =>
              run('seeds', () =>
                apiPost(`${base}/seeds`, {
                  version: c.version,
                  reason: reason.trim(),
                  seeds: Object.entries(seeds)
                    .filter(([, s]) => s.trim() !== '')
                    .map(([entryId, s]) => ({ entryId, seed: Number(s) })),
                }),
              )
            }
          >
            {t('seeding.saveSeeds')}
          </Button>
        </div>
      )}
      {!seedsPublished && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={pending === 'publishSeeds'}
            onClick={() =>
              run('publishSeeds', () => apiPost(`${base}/seeds/publish`, { version: c.version }))
            }
          >
            {t('seeding.publishSeeds')}
          </Button>
          <span className="text-sm text-ink-muted">
            {manual ? t('seeding.publishManual') : t('seeding.publishRandom')}
          </span>
        </div>
      )}
      {seedsPublished && (
        <div>
          <h3 className="text-lg">{t('seeding.drawTitle')}</h3>
          <p className="mb-3 text-sm text-ink-muted">{t('seeding.drawHint')}</p>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <Field
              id="draw-start"
              type="datetime-local"
              label={t('seeding.startsAt')}
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
            />
            <Field
              id="draw-hours"
              type="number"
              inputMode="numeric"
              min={1}
              max={336}
              label={t('seeding.roundHours')}
              value={roundHours}
              onChange={(e) => setRoundHours(Number(e.target.value))}
            />
          </div>
          {Object.keys(blockers).length > 0 && (
            <div className="mt-3">
              <Alert tone="warning">
                <p className="font-semibold">{t('seeding.notReady')}</p>
                <ul className="mt-1 list-disc ps-5">
                  {Object.entries(blockers).map(([k, msgs]) => (
                    <li key={k}>
                      <bdi className="font-semibold">{label(k)}</bdi>: {msgs.join('; ')}
                    </li>
                  ))}
                </ul>
              </Alert>
            </div>
          )}
          {error && !Object.keys(blockers).length && (
            <div className="mt-3">
              <Alert tone="error">{error}</Alert>
            </div>
          )}
          <Button className="mt-3" loading={pending === 'draw'} onClick={runDraw}>
            {t('seeding.runDraw')}
          </Button>
        </div>
      )}
    </div>
  );
}

function RedrawRequest({ slug, hasDraw }: { slug: string; hasDraw: boolean }) {
  const t = useTranslations('competitions.manage.next');
  const { run, pending, error } = useAction();
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(false);
  if (!hasDraw) return null;
  return (
    <div className="flex flex-col gap-3">
      <TextArea
        id="redraw-reason"
        label={t('drawn.redrawReason')}
        hint={t('drawn.redrawHint')}
        rows={2}
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      {error && <Alert tone="error">{error}</Alert>}
      {sent && <Alert tone="success">{t('drawn.sent')}</Alert>}
      <div>
        <Button
          variant="secondary"
          loading={pending === 'redraw'}
          onClick={async () => {
            if (
              await run('redraw', () =>
                apiPost(`/competitions/${slug}/redraw-requests`, { reason: reason.trim() }),
              )
            ) {
              setSent(true);
              setReason('');
            }
          }}
        >
          {t('drawn.request')}
        </Button>
      </div>
    </div>
  );
}
