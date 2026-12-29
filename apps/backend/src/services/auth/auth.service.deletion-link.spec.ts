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
import { AuthService as AuthChecker } from '@gitroom/helpers/auth/auth.service';

const build = (opts: { deleted?: boolean; user?: any } = {}) => {
  const users = {
    isAccountDeleted: vi.fn().mockResolvedValue(!!opts.deleted),
    getUserById: vi
      .fn()
      .mockResolvedValue(
        opts.user === undefined
          ? { id: 'u1', email: 'a@post.ai', providerName: 'LOCAL' }
          : opts.user
      ),
    getDeleteAccountInfo: vi.fn().mockResolvedValue({ ownedOrgs: 1 }),
    getOrgsToDeleteForAccount: vi.fn().mockResolvedValue([{ id: 'org' }]),
    deleteAccount: vi.fn().mockResolvedValue(undefined),
  };
  const payment = { cancelAllSubscriptions: vi.fn().mockResolvedValue(undefined) };
  const service = new AuthService(
    users as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    payment as any
  );
  return { service, users, payment };
};

const link = (
  payload: object = {},
  options: Record<string, unknown> = { expiresIn: '24h' }
) =>
  AuthChecker.signJWT(
    {
      id: 'u1',
      type: 'delete-account',
      expires: new Date(Date.now() + 3600_000).toISOString(),
      ...payload,
    },
    options as any
  );

describe('AuthService deletion link', () => {
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret';
  });

  it('shows the account for a valid link, without a session', async () => {
    const { service } = build();
    const result = await service.getDeletionLink(link());

    expect(result).toMatchObject({ valid: true, deleted: false, email: 'a@post.ai' });
  });

  it('rejects a token that is not a deletion link', async () => {
    const { service, users } = build();
    const result = await service.getDeletionLink(link({ type: 'forgot' }));

    expect(result).toEqual({ deleted: false, valid: false });
    expect(users.getUserById).not.toHaveBeenCalled();
  });

  it('rejects a token signed with another secret', async () => {
    const { service } = build();
    const forged = AuthChecker.signJWT({ id: 'u1', type: 'delete-account' }, {
      expiresIn: '24h',
    });
    process.env.JWT_SECRET = 'another-secret';

    expect(await service.getDeletionLink(forged)).toEqual({
      deleted: false,
      valid: false,
    });
  });

  it('rejects a link past its expiry date', async () => {
    const { service } = build();
    const expired = link({ expires: new Date(Date.now() - 1000).toISOString() });

    expect((await service.getDeletionLink(expired)).valid).toBe(false);
  });

  it('says the account is deleted when it already is', async () => {
    const { service } = build({ deleted: true });

    expect(await service.getDeletionLink(link())).toEqual({
      deleted: true,
      valid: false,
    });
  });

  it('does not delete anything for an invalid link', async () => {
    const { service, users } = build();

    await expect(service.deleteAccountFromLink('garbage')).rejects.toThrow();
    await expect(
      service.deleteAccountFromLink(link({ type: 'forgot' }))
    ).rejects.toThrow();
    expect(users.deleteAccount).not.toHaveBeenCalled();
  });

  it('cancels billing and deletes only the account of the link', async () => {
    const { service, users, payment } = build();

    await service.deleteAccountFromLink(link());

    expect(payment.cancelAllSubscriptions).toHaveBeenCalledWith('org');
    expect(users.deleteAccount).toHaveBeenCalledTimes(1);
    expect(users.deleteAccount).toHaveBeenCalledWith('u1');
  });

  it('keeps the account when the subscription cannot be cancelled', async () => {
    const { service, users, payment } = build();
    payment.cancelAllSubscriptions.mockRejectedValue(new Error('stripe'));

    await expect(service.deleteAccountFromLink(link())).rejects.toThrow();
    expect(users.deleteAccount).not.toHaveBeenCalled();
  });
});
