/** Port: outgoing e-mail. */
export abstract class Mailer {
  abstract send(to: string, subject: string, html: string): Promise<void>;
}
