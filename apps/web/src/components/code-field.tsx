'use client';

import { useTranslations } from '@/lib/copy';
import { Field } from './ui';

/**
 * Input for an authenticator code (6 digits) or, when allowed, a recovery code (XXXXX-XXXXX).
 * Uses the one-time-code autocomplete so phones can fill it from the authenticator.
 */
export function CodeField({
  id,
  value,
  onChange,
  allowRecovery = false,
  recovery = false,
  error,
  autoFocus = true,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  allowRecovery?: boolean;
  /** Show the recovery-code variant (letters, 11 characters). */
  recovery?: boolean;
  error?: string;
  autoFocus?: boolean;
}) {
  const t = useTranslations('login');
  return (
    <Field
      id={id}
      name="code"
      label={recovery ? t('recoveryCode') : t('code')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="one-time-code"
      inputMode={recovery ? 'text' : allowRecovery ? 'text' : 'numeric'}
      pattern={recovery ? undefined : allowRecovery ? undefined : '[0-9]*'}
      maxLength={recovery || allowRecovery ? 11 : 6}
      autoCapitalize={recovery ? 'characters' : 'off'}
      spellCheck={false}
      dir="ltr"
      required
      autoFocus={autoFocus}
      error={error}
    />
  );
}
