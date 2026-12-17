'use client';

import type {
  MfaEnrollmentResponse,
  MfaStatusResponse,
  RecoveryCodesResponse,
} from '@efp/contracts';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import { useTranslations } from '@/lib/copy';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { CodeField } from '@/components/code-field';
import { ConfirmDialog } from '@/components/dialog';
import { useStepUp } from '@/components/step-up';
import { Alert, Button, Chip } from '@/components/ui';
import { apiPost } from '@/lib/api';
import { useErrorText } from '@/lib/use-error-text';

type Stage =
  | { kind: 'idle' }
  | { kind: 'enrolling'; enrollment: MfaEnrollmentResponse; qrSvg: string }
  | { kind: 'codes'; codes: string[]; justEnabled: boolean };

export function TwoStepSection({ status }: { status: MfaStatusResponse }) {
  const t = useTranslations('security');
  const errorText = useErrorText();
  const router = useRouter();
  const { withStepUp, stepUpDialog } = useStepUp();
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disableError, setDisableError] = useState<string | null>(null);

  async function start() {
    setPending('start');
    setError(null);
    try {
      const enrollment = await apiPost<MfaEnrollmentResponse>('/auth/mfa/enroll');
      // The QR code is drawn here, in the browser: the secret never goes to another service.
      const qrSvg = await QRCode.toString(enrollment.otpauthUri, {
        type: 'svg',
        margin: 1,
        width: 192,
      });
      setCode('');
      setStage({ kind: 'enrolling', enrollment, qrSvg });
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(null);
    }
  }

  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending('confirm');
    setError(null);
    try {
      const res = await apiPost<RecoveryCodesResponse>('/auth/mfa/enroll/confirm', { code });
      setStage({ kind: 'codes', codes: res.recoveryCodes, justEnabled: true });
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(null);
    }
  }

  async function regenerate() {
    setPending('regenerate');
    setError(null);
    try {
      const res = await withStepUp(() =>
        apiPost<RecoveryCodesResponse>('/auth/mfa/recovery-codes'),
      );
      setStage({ kind: 'codes', codes: res.recoveryCodes, justEnabled: false });
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(null);
    }
  }

  async function disable() {
    setPending('disable');
    setDisableError(null);
    try {
      await apiPost('/auth/mfa/disable', { code: disableCode });
      setDisableOpen(false);
      router.refresh();
    } catch (err) {
      setDisableError(errorText.message(err));
    } finally {
      setPending(null);
    }
  }

  if (stage.kind === 'codes') {
    return (
      <RecoveryCodes
        codes={stage.codes}
        justEnabled={stage.justEnabled}
        onDone={() => {
          setStage({ kind: 'idle' });
          router.refresh();
        }}
      />
    );
  }

  if (stage.kind === 'enrolling') {
    return (
      <form onSubmit={confirm} className="flex flex-col gap-4" noValidate>
        <p className="text-sm text-ink-muted">{t('scan')}</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div
            role="img"
            aria-label={t('qrLabel')}
            className="size-48 shrink-0 overflow-hidden rounded-[var(--radius-control)] bg-white p-1"
            // Generated locally from the otpauth URI by the qrcode library; no user input.
            dangerouslySetInnerHTML={{ __html: stage.qrSvg }}
          />
          <div className="min-w-0">
            <p className="text-xs text-ink-muted">{t('manualKey')}</p>
            <p className="mt-1 break-all font-mono text-sm tracking-wider" dir="ltr">
              {stage.enrollment.secret.replace(/(.{4})/g, '$1 ').trim()}
            </p>
          </div>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <CodeField id="enroll-code" value={code} onChange={setCode} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending === 'confirm'}>
            {t('confirm')}
          </Button>
          <Button variant="ghost" onClick={() => setStage({ kind: 'idle' })}>
            {t('cancelSetup')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {stepUpDialog}
      <div className="flex flex-wrap items-center gap-2">
        {status.enabled ? (
          <Chip tone="green" icon={<ShieldCheck className="size-3.5" aria-hidden />}>
            {t('on')}
          </Chip>
        ) : (
          <Chip tone="amber" icon={<ShieldOff className="size-3.5" aria-hidden />}>
            {t('off')}
          </Chip>
        )}
        {status.required && <span className="text-sm text-ink-muted">{t('requiredForStaff')}</span>}
      </div>
      <p className="text-sm text-ink-muted">{t('intro')}</p>
      {error && <Alert tone="error">{error}</Alert>}

      {!status.enabled && (
        <div>
          <Button onClick={start} loading={pending === 'start'}>
            {t('turnOn')}
          </Button>
        </div>
      )}

      {status.enabled && (
        <>
          <p className="text-sm">{t('remaining', { count: status.recoveryCodesRemaining })}</p>
          {status.recoveryCodesRemaining <= 3 && <Alert tone="warning">{t('lowCodes')}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={regenerate} loading={pending === 'regenerate'}>
              {t('newCodes')}
            </Button>
            {!status.required && (
              <Button variant="danger" onClick={() => setDisableOpen(true)}>
                {t('turnOff')}
              </Button>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={disableOpen}
        title={t('turnOffTitle')}
        body={t('turnOffBody')}
        confirmLabel={t('turnOff')}
        tone="danger"
        loading={pending === 'disable'}
        error={disableError}
        onConfirm={disable}
        onClose={() => {
          setDisableOpen(false);
          setDisableCode('');
          setDisableError(null);
        }}
      >
        {disableOpen && (
          <CodeField
            id="disable-code"
            value={disableCode}
            onChange={setDisableCode}
            allowRecovery
          />
        )}
      </ConfirmDialog>
    </div>
  );
}

function RecoveryCodes({
  codes,
  justEnabled,
  onDone,
}: {
  codes: string[];
  justEnabled: boolean;
  onDone: () => void;
}) {
  const t = useTranslations('security');
  const [copied, setCopied] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  useEffect(() => {
    const blob = new Blob([`eFootball Platform recovery codes\n\n${codes.join('\n')}\n`], {
      type: 'text/plain',
    });
    const url = URL.createObjectURL(blob);
    setDownloadUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [codes]);

  return (
    <div className="flex flex-col gap-4">
      {justEnabled && <Alert tone="success">{t('enabledNotice')}</Alert>}
      <h3 className="font-semibold">{t('codesTitle')}</h3>
      <p className="text-sm text-ink-muted">{t('codesIntro')}</p>
      <ol
        aria-label={t('codesTitle')}
        className="grid grid-cols-2 gap-2 rounded-[var(--radius-control)] border border-line bg-surface-2 p-4 font-mono text-sm tracking-wider"
        dir="ltr"
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(codes.join('\n'));
            setCopied(true);
          }}
        >
          {copied ? t('copied') : t('copyCodes')}
        </Button>
        {downloadUrl && (
          <a
            href={downloadUrl}
            download="efootball-platform-recovery-codes.txt"
            className="inline-flex h-11 items-center rounded-[var(--radius-control)] border border-line bg-surface-2 px-5 text-sm hover:border-line-strong hover:bg-surface-3"
          >
            {t('downloadCodes')}
          </a>
        )}
        <Button onClick={onDone}>{t('codesSaved')}</Button>
      </div>
    </div>
  );
}
