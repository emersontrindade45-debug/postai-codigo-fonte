import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { AgenciesService } from './agencies.service';

vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);

const row = {
  id: 'agency1',
  userId: 'user1',
  name: 'Agência X',
  slug: 'agencia-x',
  website: 'https://x.com.br',
  facebook: null,
  instagram: '@x',
  twitter: null,
  linkedIn: null,
  youtube: null,
  tiktok: null,
  otherSocialMedia: 'secret',
  shortDescription: 'curta',
  description: 'longa',
  approved: true,
  deletedAt: null,
  logo: { id: 'm1', path: '/uploads/x.png', organizationId: 'org1' },
  niches: [{ agencyId: 'agency1', niche: 'Food' }],
};

describe('AgenciesService', () => {
  it('lists agencies without the owner or internal fields', async () => {
    const service = new AgenciesService(
      { getAllAgencies: vi.fn().mockResolvedValue([row]) } as any,
      {} as any
    );

    const [agency] = await service.getPublicAgencies();

    expect(agency).toEqual({
      name: 'Agência X',
      slug: 'agencia-x',
      website: 'https://x.com.br',
      facebook: null,
      instagram: '@x',
      twitter: null,
      linkedIn: null,
      youtube: null,
      tiktok: null,
      shortDescription: 'curta',
      description: 'longa',
      logo: { path: '/uploads/x.png' },
      niches: ['Food'],
    });
    expect(agency).not.toHaveProperty('userId');
    expect(agency).not.toHaveProperty('id');
  });

  it('answers null for a slug without an approved agency', async () => {
    const service = new AgenciesService(
      { getAgencyInformation: vi.fn().mockResolvedValue(null) } as any,
      {} as any
    );

    expect(await service.getPublicAgency('nope')).toBeNull();
  });

  it('sends the decline email to the owner', async () => {
    const sendEmail = vi.fn();
    const service = new AgenciesService(
      {
        approveOrDecline: vi.fn(),
        getAgencyById: vi.fn().mockResolvedValue({
          ...row,
          approved: false,
          user: { email: 'dono@x.com' },
        }),
      } as any,
      { sendEmail } as any
    );

    await service.approveOrDecline('admin@x.com', 'decline', 'agency1');

    expect(sendEmail.mock.calls[0][0]).toBe('dono@x.com');
    expect(sendEmail.mock.calls[0][1]).toContain('não foi aprovada');
  });

  it('escapes what the user typed before it goes into the email to the admin', async () => {
    const sendEmail = vi.fn();
    const service = new AgenciesService(
      { createAgency: vi.fn().mockResolvedValue({ id: 'agency1' }) } as any,
      { sendEmail } as any
    );

    await service.createAgency({ id: 'user1' } as any, {
      name: '<script>alert(1)</script>',
      website: 'https://x.com.br',
      logo: { id: 'm1', path: '"><img src=x>' },
      niches: ['Food'],
      shortDescription: 'a',
      description: '<b>b</b>',
    } as any);

    const html = sendEmail.mock.calls[0][2] as string;
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<b>b</b>');
    expect(html).toContain('/agencies/action/approve/agency1');
  });

  it('sends the new agency notice to AGENCY_NOTIFY_EMAIL, or to the sender address without it', async () => {
    const sendEmail = vi.fn();
    const service = new AgenciesService(
      { createAgency: vi.fn().mockResolvedValue({ id: 'agency1' }) } as any,
      { sendEmail } as any
    );
    const body = {
      name: 'X',
      website: 'https://x.com.br',
      logo: { id: 'm1', path: '/uploads/x.png' },
      niches: ['Food'],
      shortDescription: 'a',
      description: 'b',
    } as any;

    vi.stubEnv('EMAIL_FROM_ADDRESS', 'sender@x.com');
    vi.stubEnv('AGENCY_NOTIFY_EMAIL', 'owner@x.com');
    await service.createAgency({ id: 'user1' } as any, body);
    expect(sendEmail.mock.calls[0][0]).toBe('owner@x.com');

    vi.stubEnv('AGENCY_NOTIFY_EMAIL', '');
    await service.createAgency({ id: 'user1' } as any, body);
    expect(sendEmail.mock.calls[1][0]).toBe('sender@x.com');
    vi.unstubAllEnvs();
  });
});
