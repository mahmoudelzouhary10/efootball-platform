/**
 * Secret redaction for logs. Two layers:
 *  1. Values under sensitive keys are replaced, at any depth.
 *  2. Strings are scanned for `key=value` pairs whose key is sensitive (URLs, query strings,
 *     "token=..." in messages) and the value is replaced.
 *
 * This is a deny list. A new secret field must be added here, and a test in
 * test/logging.int.test.ts must prove it is redacted.
 */
export const REDACTED = '[REDACTED]';

/** Matched case-insensitively against object keys, after removing `_` and `-`. */
const SENSITIVE_KEY =
  /^(password|currentpassword|newpassword|passwordhash|token|tokenhash|challengetoken|recoverytoken|accesstoken|refreshtoken|authorization|cookie|setcookie|secret|secretciphertext|totpsecret|mfasecret|code|recoverycode|recoverycodes|codes|otp|apikey|streamkey|roomcode|roompassword|sessionid|sessiontoken)$/i;

/** `token=abc`, `code: 123456`, `"password":"x"`, `stream_key=...` inside free text. */
const SENSITIVE_PAIR =
  /\b(password|token|secret|code|recovery[_-]?code|stream[_-]?key|room[_-]?code|api[_-]?key|authorization|cookie|efp_session|__Host-efp_session)(["']?\s*[:=]\s*["']?)([^\s"'&;,}]+)/gi;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key.replace(/[-_]/g, ''));
}

export function scrubString(value: string): string {
  return value.replace(SENSITIVE_PAIR, (_m, key: string, sep: string) => `${key}${sep}${REDACTED}`);
}

/** Returns a redacted deep copy. Errors keep their name, message and stack (all scrubbed). */
export function scrub(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[Truncated]';
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  if (value instanceof Error) {
    return {
      type: value.name,
      message: scrubString(value.message),
      stack: value.stack ? scrubString(value.stack) : undefined,
    };
  }
  if (Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`;
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = isSensitiveKey(k) ? REDACTED : scrub(v, depth + 1);
  }
  return out;
}
