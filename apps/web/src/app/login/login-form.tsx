'use client';

import {
  MFA_RESET_STATEMENT_MAX,
  MFA_RESET_STATEMENT_MIN,
  type LoginChallengeResponse,
  type MeResponse,
} from '@efp/contracts';
import { useTranslations } from '@/lib/copy';
import { useState, type FormEvent } from 'react';
import { CodeField } from '@/components/code-field';
import { Alert, Button, Field, TextArea } from '@/components/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiPost } from '@/lib/api';
import { useErrorText } from '@/lib/use-error-text';

type LoginAnswer = MeResponse | LoginChallengeResponse;

/** Password first; when two-step verification is on, a second step asks for the code. */
export function LoginForm() {
  const t = useTranslations('login');
  const tRegister = useTranslations('register');
  const errorText = useErrorText();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [lost, setLost] = useState<'form' | 'sent' | null>(null);
  const [statement, setStatement] = useState('');

  function done() {
    router.replace('/dashboard');
    router.refresh();
  }

  async function onPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const answer = await apiPost<LoginAnswer>('/auth/login', {
        identifier: String(form.get('identifier') ?? ''),
        password: String(form.get('password') ?? ''),
      });
      if ('mfaRequired' in answer) {
        setChallenge(answer.challengeToken);
        setPending(false);
        return;
      }
      done();
    } catch (err) {
      setError(errorText.message(err));
      setPending(false);
    }
  }

  async function onCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await apiPost('/auth/login/mfa', { challengeToken: challenge, code });
      done();
    } catch (err) {
      setError(errorText.message(err));
      setPending(false);
    }
  }

  async function onLost(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await apiPost('/auth/mfa/reset-request', { challengeToken: challenge, statement });
      setLost('sent');
    } catch (err) {
      setError(errorText.message(err));
    } finally {
      setPending(false);
    }
  }

  if (challenge && lost === 'sent') {
    return <Alert tone="success">{t('lostSent')}</Alert>;
  }

  if (challenge && lost === 'form') {
    return (
      <form onSubmit={onLost} className="flex flex-col gap-4" noValidate>
        <h2 className="text-lg font-semibold">{t('lostTitle')}</h2>
        <p className="text-sm text-ink-muted">{t('lostIntro')}</p>
        <ol className="list-decimal space-y-1 ps-5 text-sm text-ink-muted">
          <li>{t('lostStep1')}</li>
          <li>{t('lostStep2')}</li>
          <li>{t('lostStep3')}</li>
        </ol>
        {error && <Alert tone="error">{error}</Alert>}
        <TextArea
          id="statement"
          label={t('lostStatement')}
          hint={t('lostStatementHint')}
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          minLength={MFA_RESET_STATEMENT_MIN}
          maxLength={MFA_RESET_STATEMENT_MAX}
          required
        />
        <Button
          type="submit"
          loading={pending}
          disabled={statement.trim().length < MFA_RESET_STATEMENT_MIN}
        >
          {t('lostSubmit')}
        </Button>
        <button
          type="button"
          className="self-start text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
          onClick={() => {
            setLost(null);
            setError(null);
          }}
        >
          {t('lostBack')}
        </button>
      </form>
    );
  }

  if (challenge) {
    return (
      <form onSubmit={onCode} className="flex flex-col gap-4" noValidate>
        <h2 className="text-lg font-semibold">{t('codeTitle')}</h2>
        <p className="text-sm text-ink-muted">
          {useRecovery ? t('recoveryIntro') : t('codeIntro')}
        </p>
        {error && <Alert tone="error">{error}</Alert>}
        <CodeField
          key={useRecovery ? 'recovery' : 'totp'}
          id="code"
          value={code}
          onChange={setCode}
          recovery={useRecovery}
        />
        <Button type="submit" loading={pending}>
          {t('verify')}
        </Button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <button
            type="button"
            className="text-ink-muted underline underline-offset-4 hover:text-ink"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode('');
              setError(null);
            }}
          >
            {useRecovery ? t('useApp') : t('useRecovery')}
          </button>
          <button
            type="button"
            className="text-ink-muted underline underline-offset-4 hover:text-ink"
            onClick={() => {
              setChallenge(null);
              setCode('');
              setError(null);
            }}
          >
            {t('startOver')}
          </button>
        </div>
        <button
          type="button"
          className="self-start text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
          onClick={() => {
            setLost('form');
            setError(null);
          }}
        >
          {t('lostAccess')}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onPassword} className="flex flex-col gap-4" noValidate>
      {error && <Alert tone="error">{error}</Alert>}
      <Field
        id="identifier"
        name="identifier"
        label={t('identifier')}
        autoComplete="username"
        dir="ltr"
        required
        maxLength={254}
      />
      <Field
        id="password"
        name="password"
        type="password"
        label={t('password')}
        autoComplete="current-password"
        dir="ltr"
        required
        maxLength={128}
      />
      <Button type="submit" loading={pending}>
        {t('submit')}
      </Button>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link
          href="/forgot-password"
          className="text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          {t('forgot')}
        </Link>
        <span className="text-ink-muted">
          {t('noAccount')}{' '}
          <Link href="/register" className="text-accent underline underline-offset-4">
            {tRegister('title')}
          </Link>
        </span>
      </div>
    </form>
  );
}
