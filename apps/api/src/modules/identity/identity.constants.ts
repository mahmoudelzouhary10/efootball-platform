import type { RateLimitRule } from '../../common/rate-limit/rate-limiter.service';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const SESSION_IDLE_TTL_MS = 7 * DAY;
export const SESSION_ABSOLUTE_TTL_MS = 30 * DAY;
/** Avoid a DB write on every request: only extend the idle expiry this often. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * MINUTE;

export const EMAIL_VERIFICATION_TTL_MS = 24 * HOUR;
export const PASSWORD_RESET_TTL_MS = 30 * MINUTE;
/** Time between a correct password and entering the code. */
export const MFA_CHALLENGE_TTL_MS = 5 * MINUTE;
/** How long a step-up (fresh code) authorizes sensitive actions. */
export const STEP_UP_TTL_MS = 5 * MINUTE;

export const SESSION_COOKIE = 'efp_session';
/** With Secure cookies we use the __Host- prefix: no Domain, Path=/, HTTPS only. */
export const SESSION_COOKIE_SECURE = '__Host-efp_session';

export const RateLimits = {
  loginByIp: { name: 'login:ip', limit: 30, windowSeconds: 15 * 60 },
  loginByAccount: { name: 'login:account', limit: 10, windowSeconds: 15 * 60 },
  registerByIp: { name: 'register:ip', limit: 10, windowSeconds: 60 * 60 },
  resetRequestByIp: { name: 'reset-request:ip', limit: 10, windowSeconds: 60 * 60 },
  resetRequestByEmail: { name: 'reset-request:email', limit: 3, windowSeconds: 60 * 60 },
  resendVerificationByUser: { name: 'resend-verification:user', limit: 3, windowSeconds: 60 * 60 },
  tokenRedeemByIp: { name: 'token-redeem:ip', limit: 30, windowSeconds: 15 * 60 },
  passwordChangeByUser: { name: 'password-change:user', limit: 10, windowSeconds: 15 * 60 },
  /** Every code check for an account: sign-in, step-up, enrolment, disable. */
  mfaVerifyByUser: { name: 'mfa-verify:user', limit: 8, windowSeconds: 15 * 60 },
  /** Code attempts on one sign-in challenge. After this, sign in with the password again. */
  mfaChallengeAttempts: { name: 'mfa-challenge', limit: 5, windowSeconds: 10 * 60 },
  loginMfaByIp: { name: 'login-mfa:ip', limit: 30, windowSeconds: 15 * 60 },
  /** Two-step reset requests (O-120): few per account and per address, all reviewed by a human. */
  mfaResetByUser: { name: 'mfa-reset:user', limit: 3, windowSeconds: 24 * 60 * 60 },
  mfaResetByIp: { name: 'mfa-reset:ip', limit: 10, windowSeconds: 60 * 60 },
  mfaEnrollByUser: { name: 'mfa-enroll:user', limit: 10, windowSeconds: 60 * 60 },
  /** Failed break-glass attempts, per target account. */
  ownerRecoveryFailures: { name: 'owner-recovery:fail', limit: 5, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

/** The email link that confirms a two-step reset request. */
export const MFA_RESET_CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;
