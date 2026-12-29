import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, unknown>();
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {
    get: async (key: string): Promise<unknown> => store.get(key),
    set: async (key: string, value: unknown) => {
      store.set(key, value);
    },
    del: async (key: string) => (store.delete(key) ? 1 : 0),
    incr: async (key: string) => {
      const value = Number(store.get(key) || 0) + 1;
      store.set(key, value);
      return value;
    },
    expire: async () => 1,
  },
}));

// these pull Prisma, Temporal and the providers' SDKs in
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/users/users.service',
  () => ({ UsersService: class {} })
);
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service',
  () => ({ OrganizationService: class {} })
);
vi.mock('@gitroom/nestjs-libraries/services/email.service', () => ({
  EmailService: class {},
  emailButton: (label: string, href: string) => `<a href="${href}">${label}</a>`,
}));
vi.mock('@gitroom/backend/services/auth/providers/providers.manager', () => ({
  AuthProviderManager: class {},
}));
vi.mock(
  '@gitroom/nestjs-libraries/services/attribution/attribution.service',
  () => ({ AttributionService: class {} })
);
vi.mock('@gitroom/nestjs-libraries/track/track.service', () => ({
  TrackService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/newsletter/newsletter.service', () => ({
  NewsletterService: { register: async () => {} },
}));

import { AuthService } from './auth.service';

const build = (existing?: any, organizations = 0) => {
  const sent: { to: string; subject: string; html: string }[] = [];
  const users = {
    getUserByEmail: vi.fn().mockResolvedValue(existing || null),
    activateUser: vi.fn().mockResolvedValue({}),
    removePassword: vi.fn().mockResolvedValue({}),
  };
  const organization = {
    getCount: vi.fn().mockResolvedValue(organizations),
    createOrgAndUser: vi.fn().mockResolvedValue({
      users: [{ user: { id: 'new', email: 'new@post.ai', password: '' } }],
    }),
    addUserToOrg: vi.fn(),
  };
  const email = {
    hasProvider: vi.fn().mockReturnValue(true),
    sendEmail: vi.fn(async (to: string, subject: string, html: string) => {
      sent.push({ to, subject, html });
    }),
    sendEmailSync: vi.fn(),
  };
  const service = new AuthService(
    users as any,
    organization as any,
    email as any,
    {} as any,
    { lead: vi.fn().mockResolvedValue(true) } as any,
    {} as any
  );
  const token = () => sent[0].html.match(/magic-link\/([^"]+)"/)![1];
  return { service, users, organization, email, sent, token };
};

const member = {
  id: 'u1',
  email: 'a@post.ai',
  activated: true,
  sessionsValidAfter: null as Date | null,
};

beforeEach(() => {
  store.clear();
  process.env.JWT_SECRET = 'test';
  delete process.env.DISABLE_REGISTRATION;
  delete process.env.DISALLOW_PLUS;
});

describe('magic link', () => {
  it('signs an existing account in once', async () => {
    const { service, sent, token, organization } = build({ ...member });
    expect(await service.sendMagicLink('A@post.ai')).toEqual({ sent: true });
    expect(sent[0].to).toBe('a@post.ai');
    expect(sent[0].subject).toBe('Seu link de acesso');
    expect(sent[0].html).toContain('expira em 15 minutos');
    expect(await service.checkMagicLink(token())).toEqual({
      valid: true,
      register: false,
    });

    const first = await service.confirmMagicLink(
      { token: token() },
      'ip',
      'agent'
    );
    expect(first && first.jwt).toBeTruthy();
    expect(organization.createOrgAndUser).not.toHaveBeenCalled();
    expect(
      await service.confirmMagicLink({ token: token() }, 'ip', 'agent')
    ).toBe(false);
  });

  it('creates an activated account for a new email', async () => {
    const { service, token, organization, users } = build();
    await service.sendMagicLink('new@post.ai');
    expect(await service.checkMagicLink(token())).toEqual({
      valid: true,
      register: true,
    });

    // missing company keeps the link
    await expect(
      service.confirmMagicLink({ token: token() }, 'ip', 'agent')
    ).rejects.toThrow('Company is required');

    const result = await service.confirmMagicLink(
      { token: token(), company: 'Acme' },
      'ip',
      'agent'
    );
    expect(result && result.register).toBe(true);
    expect(organization.createOrgAndUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new@post.ai',
        password: '',
        provider: 'LOCAL',
      }),
      'ip',
      'agent'
    );
    expect(users.activateUser).toHaveBeenCalledWith('new');
  });

  it('sends nothing to a new email when sign-up is closed', async () => {
    process.env.DISABLE_REGISTRATION = 'true';
    const { service, sent } = build(undefined, 1);
    expect(await service.sendMagicLink('new@post.ai')).toEqual({ sent: true });
    expect(sent).toHaveLength(0);
  });

  it('removes the password of an account it activates', async () => {
    const { service, token, users } = build({
      ...member,
      activated: false,
      password: 'someone-elses-hash',
    });
    await service.sendMagicLink('a@post.ai');
    expect(users.removePassword).not.toHaveBeenCalled();

    const result = await service.confirmMagicLink(
      { token: token() },
      'ip',
      'agent'
    );
    expect(result && result.jwt).toBeTruthy();
    expect(users.removePassword).toHaveBeenCalledWith('u1');
    expect(users.activateUser).toHaveBeenCalledWith('u1');
  });

  it('ends a link asked for before a password reset', async () => {
    const user = { ...member };
    const { service, token } = build(user);
    await service.sendMagicLink('a@post.ai');
    user.sessionsValidAfter = new Date(Date.now() + 5000);
    expect(await service.checkMagicLink(token())).toEqual({
      valid: false,
      register: false,
    });
  });

  it('limits the requests of one email', async () => {
    const { service, sent } = build({ ...member });
    for (let i = 0; i < 5; i++) {
      await service.sendMagicLink('a@post.ai');
    }
    expect(await service.sendMagicLink('a@post.ai')).toEqual({
      sent: false,
      reason: 'limit',
    });
    expect(sent).toHaveLength(5);
  });
});
