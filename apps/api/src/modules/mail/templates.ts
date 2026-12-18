import type { CompetitionNotice, SecurityNotice } from '../jobs/job-definitions';
import type { MailMessage } from './mailer';

/**
 * Plain-text transactional emails, English only (O-101). Usernames and other user content are
 * inserted as-is; they may be in any script.
 * Links point at the web app, which calls the API with the token.
 */

const SIGN_OFF = ['', '— eFootball Platform security'];

const ORGANIZER_DECISION_TEXT: Record<string, string> = {
  verified_approved: 'you are a Verified Organizer',
  application_rejected: 'your Verified Organizer application was not accepted',
  suspended: 'your organizer account is suspended',
  reinstated: 'your suspension is lifted',
  verified_revoked: 'your Verified Organizer status was revoked',
  official_appointed: 'you are an Official Organizer',
  official_removed: 'your Official Organizer status was removed',
  appeal_upheld: 'your appeal was reviewed and the decision stays',
  appeal_overturned: 'your appeal was accepted',
};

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
    case 'mfa_reset_rejected':
      return {
        subject: 'two-step reset request declined',
        body: [
          'Your request to reset two-step verification was declined. Your account is unchanged.',
          `Reason given: ${n.reason}`,
        ],
      };
    case 'mfa_reset_cancelled':
      return {
        subject: 'two-step reset cancelled',
        body: ['The two-step verification reset on your account was cancelled. Nothing changed.'],
      };
    case 'mfa_reset_completed':
      return {
        subject: 'two-step verification was reset',
        body: [
          'Two-step verification was removed from your account and every device was signed out.',
          'Sign in with your password and turn two-step verification on again from your account page.',
          ...(n.removedRoles.length
            ? [
                `Your staff roles were removed: ${n.removedRoles.join(', ')}. They can only be given back through a new appointment.`,
              ]
            : []),
          'If you did not ask for this, change your password at once and contact the platform.',
        ],
      };
    case 'mfa_reset_approved_owner':
      return {
        subject: `two-step reset approved for ${n.targetUsername}`,
        body: [
          `${n.byUsername} approved a two-step verification reset for ${n.targetUsername}${n.isStaff ? ' (staff)' : ''}.`,
          `It takes effect at ${n.executesAt} (UTC) unless the account holder cancels it.`,
          `Reason given: ${n.reason}`,
          `Review: ${new URL('/admin/mfa-resets', appUrl).toString()}`,
        ],
      };
    case 'organizer_decision':
      return {
        subject: `organizer standing: ${ORGANIZER_DECISION_TEXT[n.decision] ?? 'updated'}`,
        body: [
          `Your organizer standing changed: ${ORGANIZER_DECISION_TEXT[n.decision] ?? n.decision}.`,
          `Reason given: ${n.reason}`,
          'You can appeal a rejection, suspension or removal once within 30 days from your organizer page.',
        ],
      };
    case 'official_organizer_appointed':
      return {
        subject: `${n.targetUsername} is now an Official Organizer`,
        body: [
          `${n.targetUsername} was appointed Official Organizer. It took effect at once.`,
          `Reason given: ${n.reason}`,
          'If you did not do this, remove the appointment and secure your account at once.',
        ],
      };
    case 'game_id_verified':
      return {
        subject: 'your Game ID is verified',
        body: [
          `Your Game ID ${n.gameId} is verified. You can now enter competitions that require it.`,
        ],
      };
    case 'game_id_rejected':
      return {
        subject: 'Game ID verification not accepted',
        body: [
          'Your Game ID verification was not accepted.',
          `Reason given: ${n.reason}`,
          'You can try again, or appeal the decision once from your profile within 30 days.',
        ],
      };
    case 'game_id_revoked':
      return {
        subject: 'Game ID verification revoked',
        body: [
          'The verification of your Game ID was revoked.',
          `Reason given: ${n.reason}`,
          'You can appeal once from your profile within 30 days. Someone other than the person who decided will review it.',
        ],
      };
    case 'game_id_reverification_required':
      return {
        subject: 'verify your Game ID again',
        body: ['Your Game ID needs to be verified again.', `Reason given: ${n.reason}`],
      };
    case 'game_id_appeal_decided':
      return {
        subject: `Game ID appeal ${n.outcome === 'overturned' ? 'accepted' : 'not accepted'}`,
        body: [
          n.outcome === 'overturned'
            ? 'Your appeal was accepted and your Game ID is verified again.'
            : 'Your appeal was reviewed and the decision stays.',
          `Reason given: ${n.reason}`,
        ],
      };
    case 'game_id_conflict_decided':
      return {
        subject: 'your Game ID ownership claim was reviewed',
        body: [
          n.outcome === 'dismissed'
            ? 'Your claim was reviewed and no change was made.'
            : 'Your claim was reviewed. The current holder of the Game ID must now prove ownership again. The Game ID is never moved to another profile automatically.',
          `Reason given: ${n.reason}`,
        ],
      };
    case 'mfa_reset_staff_request':
      return {
        subject: `staff account ${n.targetUsername} asked for a two-step reset`,
        body: [
          `${n.targetUsername} holds a staff role and asked to reset two-step verification. Only you can decide it.`,
          'Confirm who is asking outside the platform before you approve.',
          `Review: ${new URL('/admin/mfa-resets', appUrl).toString()}`,
        ],
      };
  }
}

export function mfaResetConfirmEmail(to: string, username: string, link: string): MailMessage {
  return {
    to,
    subject: 'Confirm your two-step reset request',
    text: [
      `Hi ${username},`,
      '',
      'Someone who knows your password asked to reset two-step verification on your account,',
      'because they no longer have the authenticator or the recovery codes.',
      '',
      'If that was you, confirm the request with this link (valid for 24 hours):',
      link,
      '',
      'A member of the platform team will then review it. Nobody will ever ask you for a code,',
      'a password or access to your game account.',
      '',
      "If it wasn't you, don't open the link and change your password now.",
      ...SIGN_OFF,
    ].join('\n'),
  };
}

export function mfaResetCancelEmail(
  to: string,
  username: string,
  executesAt: string,
  link: string,
): MailMessage {
  return {
    to,
    subject: 'Security: two-step reset approved',
    text: [
      `Hi ${username},`,
      '',
      `Your two-step verification reset was approved. It will happen at ${executesAt} (UTC):`,
      'two-step verification will be removed and every device signed out.',
      '',
      "If you didn't ask for this, cancel it with this link before then:",
      link,
      ...SIGN_OFF,
    ].join('\n'),
  };
}

const FIELD_NAMES: Record<string, string> = {
  format: 'format',
  capacity: 'number of places',
  gamesPerEncounter: 'games per encounter',
  points: 'points',
  seedingMethod: 'seeding method',
  roster: 'roster rules',
  deadlines: 'deadlines',
  evidencePolicy: 'evidence policy',
  ranking: 'ranking order',
};

/** Competition notices: rule changes after the freeze and their decisions. */
export function competitionNoticeEmail(
  to: string,
  username: string,
  notice: CompetitionNotice,
  appUrl: string,
): MailMessage {
  const page = new URL(`/competitions/${notice.slug}`, appUrl).toString();
  const done = (subject: string, lines: string[]): MailMessage => ({
    to,
    subject: `${notice.competitionName}: ${subject}`,
    text: [`Hi ${username},`, '', ...lines, page, '', '— eFootball Platform'].join('\n'),
  });
  if (notice.type === 'entry_confirmed') {
    return done('your place is confirmed', [
      notice.how === 'promoted'
        ? `A place opened up and you moved from the waiting list to a confirmed place in ${notice.competitionName}.`
        : `Your entry in ${notice.competitionName} was approved. Your place is confirmed.`,
    ]);
  }
  if (notice.type === 'entry_rejected') {
    return done('entry not accepted', [
      `Your entry in ${notice.competitionName} was not accepted.`,
      `Reason given: ${notice.reason}`,
    ]);
  }
  if (notice.type === 'entry_withdrawn_no_check_in') {
    return done('removed for missing check-in', [
      `You did not check in before check-in closed, so your entry in ${notice.competitionName} was withdrawn before the draw.`,
      'No match was played and no result or loss is recorded against you.',
    ]);
  }
  if (notice.type === 'rule_exception_rejected') {
    return {
      to,
      subject: `${notice.competitionName}: rule change request rejected`,
      text: [
        `Hi ${username},`,
        '',
        `The requested change to the rules of ${notice.competitionName} was rejected. The current rules stay in force.`,
        `Reason given: ${notice.reason}`,
        page,
        '',
        '— eFootball Platform',
      ].join('\n'),
    };
  }
  const fields = notice.changedFields.map((f) => FIELD_NAMES[f] ?? f).join(', ');
  return {
    to,
    subject: `${notice.competitionName}: the rules are changing`,
    text: [
      `Hi ${username},`,
      '',
      `An approved exception changes the rules of ${notice.competitionName} from version ${notice.fromVersion} to version ${notice.toVersion}.`,
      `What changes: ${fields}.`,
      `Rounds affected: ${notice.affectedRounds}`,
      `Who is affected: ${notice.affectedParticipants}`,
      `Reason given: ${notice.reason}`,
      `Read the new rules: ${page}`,
      '',
      '— eFootball Platform',
    ].join('\n'),
  };
}
