import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emailButton, EmailService } from './email.service';

const env = { ...process.env };

const render = async (body: string) => {
  const service = new EmailService({} as any);
  const sendEmail = vi.fn().mockResolvedValue({});
  service.emailService.sendEmail = sendEmail;
  await service.sendEmailSync('a@post.ai', 'Assunto', body);
  return sendEmail.mock.calls[0][2] as string;
};

beforeEach(() => {
  process.env.EMAIL_FROM_ADDRESS = 'nao-responda@app.test';
  process.env.EMAIL_FROM_NAME = 'Post.aí';
  process.env.FRONTEND_URL = 'https://app.test';
});

afterEach(() => {
  process.env = { ...env };
});

describe('EmailService layout', () => {
  it('wraps the body with the brand layout', async () => {
    const html = await render(emailButton('Entrar', 'https://x.test/a'));

    expect(html).toContain('src="https://app.test/postai-email-logo.png"');
    expect(html).toContain('alt="Post.aí"');
    expect(html).toContain('href="https://x.test/a"');
    expect(html).toContain('#7a0cf8');
    // Outlook on Windows ignores max-width and the padding of a link
    expect(html).toContain('width="560"');
    expect(html).toContain('mso-padding-alt: 12px 24px');
    expect(html).not.toMatch(/display:\s*flex|linear-gradient/);
    expect(html).toContain('href="https://app.test/settings"');
    expect(html).toContain('configurações da conta');
  });

  it('leaves the logo and the settings link out without a frontend url', async () => {
    delete process.env.FRONTEND_URL;

    const html = await render('Olá');

    expect(html).not.toContain('undefined');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('/settings');
  });
});
