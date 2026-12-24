import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { Mailer } from './mailer';

@Injectable()
export class SmtpMailer extends Mailer {
  private readonly logger = new Logger(SmtpMailer.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    super();
    this.from = config.get('MAIL_FROM', 'Arcane Clash <no-reply@arcaneclash.local>');
    const port = Number(config.get('SMTP_PORT', 1025));
    const user = config.get<string>('SMTP_USER');
    this.transporter = createTransport({
      host: config.get('SMTP_HOST', 'localhost'),
      port,
      secure: port === 465, // other ports upgrade with STARTTLS when the server offers it
      requireTLS: !!user && port !== 465, // never send the password in clear
      ...(user ? { auth: { user, pass: config.get<string>('SMTP_PASS') } } : {}),
    });
  }

  async send(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, html });
    } catch (error) {
      // Never fail the request because mail is down; the user can retry.
      this.logger.error(`Could not send mail: ${(error as Error).message}`);
    }
  }
}
