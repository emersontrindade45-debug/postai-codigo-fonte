import { Injectable } from '@nestjs/common';
import { EmailInterface } from '@gitroom/nestjs-libraries/emails/email.interface';
import { ResendProvider } from '@gitroom/nestjs-libraries/emails/resend.provider';
import { EmptyProvider } from '@gitroom/nestjs-libraries/emails/empty.provider';
import { NodeMailerProvider } from '@gitroom/nestjs-libraries/emails/node.mailer.provider';
import { SesProvider } from '@gitroom/nestjs-libraries/emails/ses.provider';
import { TemporalService } from 'nestjs-temporal-core';
import { timer } from '@gitroom/helpers/utils/timer';
import { randomUUID } from 'crypto';

// the action of an email, with the address in text for when the button fails
export const emailButton = (label: string, href: string) => `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin: 24px 0 12px;">
  <tr>
    <td style="background-color: #7a0cf8; border-radius: 8px; mso-padding-alt: 12px 24px;">
      <a href="${href}" style="display: inline-block; padding: 12px 24px; color: #ffffff; font-weight: bold; text-decoration: none;">${label}</a>
    </td>
  </tr>
</table>
<div style="font-size: 12px; color: #6b7280; word-break: break-all;">
  Se o botão não funcionar, copie este link: <a href="${href}" style="color: #7a0cf8;">${href}</a>
</div>`;

@Injectable()
export class EmailService {
  emailService: EmailInterface;
  constructor(private _temporalService: TemporalService) {
    this.emailService = this.selectProvider(process.env.EMAIL_PROVIDER!);
    console.log('Email service provider:', this.emailService.name);
    for (const key of this.emailService.validateEnvKeys) {
      if (!process.env[key]) {
        console.error(`Missing environment variable: ${key}`);
      }
    }
  }

  hasProvider() {
    return !(this.emailService instanceof EmptyProvider);
  }

  selectProvider(provider: string) {
    switch (provider) {
      case 'resend':
        return new ResendProvider();
      case 'nodemailer':
        return new NodeMailerProvider();
      case 'ses':
        return new SesProvider();
      default:
        return new EmptyProvider();
    }
  }

  async sendEmail(
    to: string,
    subject: string,
    html: string,
    addTo: 'top' | 'bottom',
    replyTo?: string
  ) {
    if (!to || !subject) {
      return;
    }

    return this._temporalService.client
      .getRawClient()
      ?.workflow.start('sendSingleEmailWorkflow', {
        taskQueue: 'main',
        workflowId: `send_email_${randomUUID()}`,
        args: [{ to, subject, html, replyTo, addTo }],
      });
  }

  async sendEmailSync(
    to: string,
    subject: string,
    html: string,
    replyTo?: string
  ) {
    if (to.indexOf('@') === -1) {
      return;
    }

    if (!process.env.EMAIL_FROM_ADDRESS || !process.env.EMAIL_FROM_NAME) {
      console.log(
        'Email sender information not found in environment variables'
      );
      return;
    }

    const frontendUrl = process.env.FRONTEND_URL;
    const settingsUrl = `${frontendUrl}/settings`;
    // Mail clients show an unsubscribe link next to the sender, it opens the
    // settings where the email notifications can be turned off
    const headers = frontendUrl
      ? { 'List-Unsubscribe': `<${settingsUrl}>` }
      : undefined;

    // tables and inline styles only, mail clients ignore most of the rest
    const logo = frontendUrl
      ? `<img src="${frontendUrl}/postai-email-logo.png" alt="Post.aí" width="160" style="display: inline-block; border: 0;">`
      : `<span style="font-size: 24px; font-weight: bold; color: #0d033c;">Post.aí</span>`;
    const footer = frontendUrl
      ? `Você pode mudar suas notificações nas <a href="${settingsUrl}" style="color: #7a0cf8;">configurações da conta</a>.`
      : 'Você pode mudar suas notificações nas configurações da conta.';

    const modifiedHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f3f0ff; font-family: Arial, Helvetica, sans-serif;">
      <tr>
        <td align="center" style="padding: 32px 16px;">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width: 100%; max-width: 560px;">
            <tr>
              <td align="center" style="padding-bottom: 24px;">${logo}</td>
            </tr>
            <tr>
              <td style="background-color: #ffffff; border-radius: 12px; padding: 32px; text-align: left; word-break: break-word;">
                <h1 style="margin: 0 0 16px; font-size: 22px; color: #0d033c;">${subject}</h1>
                <div style="font-size: 15px; line-height: 1.6; color: #374151;">${html}</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-top: 24px; font-size: 12px; color: #6b7280;">
                <strong>${process.env.EMAIL_FROM_NAME}</strong><br>${footer}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    `;

    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const sends = await this.emailService.sendEmail(
          to,
          subject,
          modifiedHtml,
          process.env.EMAIL_FROM_NAME,
          process.env.EMAIL_FROM_ADDRESS,
          replyTo,
          headers
        );
        console.log(sends);
        return;
      } catch (err) {
        lastErr = err;
        console.log(`Email attempt ${attempt + 1}/3 failed:`, err);
        if (attempt < 2) {
          await timer(700);
        }
      }
    }
    console.log(`Email to ${to} failed after 3 attempts:`, lastErr);
  }
}
