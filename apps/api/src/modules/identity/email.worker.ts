import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { DB, Database } from '../../db/db.module';
import { emailDeliveries, users } from '../../db/schema';
import { EmailJob, Jobs } from '../jobs/job-definitions';
import { JobContext, JobsService } from '../jobs/jobs.service';
import { Mailer, MailMessage } from '../mail/mailer';
import {
  mfaResetCancelEmail,
  mfaResetConfirmEmail,
  passwordResetEmail,
  competitionNoticeEmail,
  securityNoticeEmail,
  verificationEmail,
} from '../mail/templates';
import { AuthTokenService } from './auth-token.service';
import {
  EMAIL_VERIFICATION_TTL_MS,
  MFA_RESET_CONFIRM_TTL_MS,
  PASSWORD_RESET_TTL_MS,
} from './identity.constants';

/**
 * Sends every transactional email, as a background job.
 *
 * Idempotency: a delivery row keyed by the job id is written after the provider accepts the
 * message, and a job whose row exists is skipped. The only window for a duplicate is a crash
 * between the provider accepting and the row being written; SMTP cannot do better than
 * at-least-once. The job id is also the Message-ID, so receiving servers can drop the copy.
 *
 * Link tokens are created here, at send time, so no token is ever stored in a job payload.
 * Issuing a token invalidates the previous one for the same purpose, so a retried job leaves
 * exactly one working link.
 */
@Injectable()
export class EmailWorker implements OnModuleInit {
  private readonly logger = new Logger('EmailWorker');

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly clock: Clock,
    private readonly jobs: JobsService,
    private readonly tokens: AuthTokenService,
    private readonly mailer: Mailer,
  ) {}

  onModuleInit(): void {
    this.jobs.register(Jobs.email, (data, job) => this.handle(data, job));
  }

  async handle(data: EmailJob, job: JobContext): Promise<void> {
    const [done] = await this.db
      .select({ jobId: emailDeliveries.jobId })
      .from(emailDeliveries)
      .where(eq(emailDeliveries.jobId, job.id));
    if (done) return;

    const [user] = await this.db.select().from(users).where(eq(users.id, data.userId)).limit(1);
    if (!user) return; // account deleted since: nothing to send

    const message = await this.build(data, user);
    if (!message) return;

    await this.mailer.send({ ...message, messageId: `<${job.id}@efp.mail>` });
    await this.db
      .insert(emailDeliveries)
      .values({ jobId: job.id, kind: data.kind, userId: user.id, sentAt: this.clock.now() })
      .onConflictDoNothing();
  }

  private async build(
    data: EmailJob,
    user: typeof users.$inferSelect,
  ): Promise<MailMessage | null> {
    switch (data.kind) {
      case 'email_verification': {
        if (user.emailVerifiedAt) return null; // verified in the meantime
        const token = await this.tokens.issue(
          user.id,
          'email_verification',
          EMAIL_VERIFICATION_TTL_MS,
        );
        return verificationEmail(user.email, user.username, this.link('/verify-email', token));
      }
      case 'password_reset': {
        if (user.status !== 'active') return null;
        const token = await this.tokens.issue(user.id, 'password_reset', PASSWORD_RESET_TTL_MS);
        return passwordResetEmail(user.email, user.username, this.link('/reset-password', token));
      }
      case 'mfa_reset_confirm': {
        const token = await this.tokens.issue(
          user.id,
          'mfa_reset_confirm',
          MFA_RESET_CONFIRM_TTL_MS,
        );
        return mfaResetConfirmEmail(
          user.email,
          user.username,
          this.link('/mfa-reset/confirm', token),
        );
      }
      case 'mfa_reset_cancel_link': {
        const ttl = new Date(data.executesAt).getTime() - this.clock.now().getTime();
        if (ttl <= 0) return null; // the window is over
        const token = await this.tokens.issue(user.id, 'mfa_reset_cancel', ttl);
        return mfaResetCancelEmail(
          user.email,
          user.username,
          data.executesAt,
          this.link('/mfa-reset/cancel', token),
        );
      }
      case 'security_notice':
        return securityNoticeEmail(user.email, user.username, data.notice, this.cfg.APP_PUBLIC_URL);
      case 'competition_notice':
        if (user.status !== 'active') return null;
        return competitionNoticeEmail(
          user.email,
          user.username,
          data.notice,
          this.cfg.APP_PUBLIC_URL,
        );
      default:
        this.logger.error(`Unknown email kind: ${(data as { kind: string }).kind}`);
        return null;
    }
  }

  private link(path: string, token: string): string {
    const url = new URL(path, this.cfg.APP_PUBLIC_URL);
    url.searchParams.set('token', token);
    return url.toString();
  }
}
