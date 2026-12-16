import type { SecurityNotice } from '../jobs/job-definitions';
import type { MailMessage } from './mailer';

/**
 * Plain-text transactional emails, English only (O-101). Usernames and other user content are
 * inserted as-is; they may be in any script.
 * Links point at the web app, which calls the API with the token.
 */

const SIGN_OFF = ['', '— eFootball Platform security'];

export function verificationEmail(to: string, username: string, link: string): MailMessage {
  return {
    to,
    subject: 'Verify your email',
    text: [
      `Hi ${username},`,
      '',
      'Confirm your email address by opening this link (valid for 24 hours):',
      link,
      '',
      "If you didn't create an account, ignore this email.",
    ].join('\n'),
  };
}

export function passwordResetEmail(to: string, username: string, link: string): MailMessage {
  return {
    to,
    subject: 'Reset your password',
    text: [
      `Hi ${username},`,
      '',
      'You asked to reset your password. Open this link (valid for 30 minutes):',
      link,
      '',
      "If you didn't ask for this, ignore this email; your password hasn't changed.",
    ].join('\n'),
  };
}

/** Security notifications. They state facts and never contain a secret or a sign-in link. */
export function securityNoticeEmail(
  to: string,
  username: string,
  notice: SecurityNotice,
  appUrl: string,
): MailMessage {
  const { subject, body } = noticeText(notice, appUrl);
  return {
    to,
    subject: `Security: ${subject}`,
    text: [`Hi ${username},`, '', ...body, ...SIGN_OFF].join('\n'),
  };
}

function noticeText(n: SecurityNotice, appUrl: string): { subject: string; body: string[] } {
  const review = `Review pending changes: ${new URL('/admin/staff', appUrl).toString()}`;
  switch (n.type) {
    case 'admin_appointment_requested':
      return {
        subject: `admin appointment requested for ${n.targetUsername}`,
        body: [
          `${n.targetUsername} will become a platform admin at ${n.effectiveAt} (UTC), unless you cancel it before then.`,
          `Reason given: ${n.reason}`,
          '',
          review,
          'If you did not request this, cancel it and secure your account at once.',
        ],
      };
    case 'admin_appointment_cancelled':
      return {
        subject: `admin appointment cancelled for ${n.targetUsername}`,
        body: [
          `The pending admin appointment of ${n.targetUsername} was cancelled.`,
          `Reason: ${n.reason}`,
        ],
      };
    case 'admin_appointment_activated':
      return {
        subject: `${n.targetUsername} is now an admin`,
        body: [`The 24-hour delay passed and ${n.targetUsername} is now a platform admin.`, review],
      };
    case 'you_are_now_admin':
      return {
        subject: 'you are now a platform admin',
        body: [
          'You have been appointed platform admin.',
          'You need two-step verification on your account before you can use the admin area.',
        ],
      };
    case 'role_granted':
      return {
        subject: `${n.role} role granted to ${n.targetUsername}`,
        body: [
          `${n.byUsername} granted the ${n.role} role to ${n.targetUsername}.`,
          `Reason: ${n.reason}`,
        ],
      };
    case 'role_revoked':
      return {
        subject: `${n.role} role removed from ${n.targetUsername}`,
        body: [
          `${n.byUsername} removed the ${n.role} role from ${n.targetUsername}.`,
          `Reason: ${n.reason}`,
        ],
      };
    case 'mfa_enabled':
      return {
        subject: 'two-step verification turned on',
        body: ['Two-step verification is now on for your account. Other devices were signed out.'],
      };
    case 'mfa_disabled':
      return {
        subject: 'two-step verification turned off',
        body: [
          'Two-step verification was turned off for your account.',
          'If this was not you, reset your password now.',
        ],
      };
    case 'recovery_codes_regenerated':
      return {
        subject: 'new recovery codes created',
        body: ['New recovery codes were created for your account. The old codes no longer work.'],
      };
    case 'owner_recovery_used':
      return {
        subject: 'emergency owner recovery was used',
        body: [
          `The emergency recovery procedure was run on the server at ${n.at} (UTC).`,
          'Two-step verification was reset and every session was signed out.',
          'If you did not do this, someone has access to the server. Treat it as an incident.',
        ],
      };
    case 'staff_sign_in_new_device':
      return {
        subject: `staff sign-in from a new device: ${n.username}`,
        body: [
          `${n.username} signed in at ${n.at} (UTC) from a device not seen before.`,
          `Device: ${n.userAgent}`,
          `Network: ${n.ipHint}`,
          'If this was not expected, revoke the session and the role.',
        ],
      };
    case 'audit_anchor':
      return {
        subject: `audit log anchor for ${n.date}`,
        body: [
          'Keep this email. It records the state of the audit log so later tampering can be detected.',
          `Entries: ${n.seq}`,
          `Chain head (SHA-256): ${n.hash}`,
        ],
      };
  }
}
