import { appendFile } from 'node:fs/promises';
import { Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** RFC 5322 Message-ID. Set from the job id, so a duplicate delivery can be recognised. */
  messageId?: string;
}

/** Outgoing email port. Implementations: SMTP (dev via mailpit, prod), log, in-memory (tests). */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}

export class SmtpMailer extends Mailer {
  private readonly transport: Transporter;

  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    super();
    this.transport = nodemailer.createTransport(smtpUrl);
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...message });
  }
}

/**
 * Development only: prints the message to the terminal instead of sending it, so links can be
 * copied. Refused in production by config. It writes to stdout directly, not through the
 * logger: the log pipeline redacts tokens, and these messages are a local inbox, not logs.
 */
export class LogMailer extends Mailer {
  private readonly logger = new Logger('LogMailer');

  async send(message: MailMessage): Promise<void> {
    this.logger.log(`Email to ${message.to}: "${message.subject}" (printed below, not logged)`);
    process.stdout.write(
      `\n----- email (development) -----\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n-------------------------------\n`,
    );
  }
}

/** End-to-end tests only: appends each message as a JSON line. Refused in production by config. */
export class FileMailer extends Mailer {
  constructor(private readonly file: string) {
    super();
  }

  async send(message: MailMessage): Promise<void> {
    await appendFile(this.file, `${JSON.stringify(message)}\n`);
  }
}

/** Test double: keeps messages in memory so tests can read tokens from them. */
export class MemoryMailer extends Mailer {
  readonly sent: MailMessage[] = [];
  private failures = 0;

  async send(message: MailMessage): Promise<void> {
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('SMTP unavailable (simulated)');
    }
    this.sent.push(message);
  }

  /** Makes the next `count` sends fail, like an unreachable SMTP server. */
  failNext(count: number): void {
    this.failures = count;
  }

  lastTo(to: string): MailMessage | undefined {
    return [...this.sent].reverse().find((m) => m.to.toLowerCase() === to.toLowerCase());
  }

  clear(): void {
    this.sent.length = 0;
    this.failures = 0;
  }
}
