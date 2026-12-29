import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PoliciesGuard } from './permissions.guard';
import { AllowReadOnlyRole, RequireWriteRole } from './permissions.ability';
import { PublicAuthMiddleware } from '@gitroom/backend/services/auth/public.auth.middleware';

// these pull Prisma and Redis in, and the role check needs neither
vi.mock('./permissions.service', () => ({ PermissionsService: class {} }));
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service',
  () => ({ OrganizationService: class {} })
);
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/oauth/oauth.service',
  () => ({ OAuthService: class {} })
);
vi.mock('@gitroom/nestjs-libraries/services/exception.filter', () => ({
  HttpForbiddenException: class extends Error {},
}));
vi.mock('@gitroom/nestjs-libraries/sentry/initialize.sentry', () => ({
  setSentryUserContext: () => {},
}));

class Routes {
  plain() {}
  @RequireWriteRole()
  writes() {}
  @AllowReadOnlyRole()
  personal() {}
}

const guard = new PoliciesGuard(new Reflector(), {} as any);

const run = (
  request: Record<string, unknown>,
  handler: keyof Routes = 'plain'
) =>
  guard.canActivate({
    switchToHttp: () => ({
      getRequest: () => ({ path: '/posts', query: {}, ...request }),
    }),
    getHandler: () => Routes.prototype[handler],
  } as any);

const member = (role?: string) => ({ id: 'org', users: [{ role }] });
const writes = ['POST', 'PUT', 'PATCH', 'DELETE'];

describe('PoliciesGuard write role', () => {
  it('keeps the three existing roles writing', async () => {
    for (const role of ['USER', 'ADMIN', 'SUPERADMIN']) {
      for (const method of writes) {
        await expect(run({ method, org: member(role) })).resolves.toBe(true);
      }
    }
  });

  it('denies VIEWER, APPROVER and an unknown role on every write', async () => {
    for (const role of ['VIEWER', 'APPROVER', 'OWNER', undefined]) {
      for (const method of writes) {
        await expect(run({ method, org: member(role) })).rejects.toThrow(
          ForbiddenException
        );
      }
    }
  });

  it('lets them read, unless the route is declared as a write', async () => {
    const org = member('VIEWER');
    await expect(run({ method: 'GET', org })).resolves.toBe(true);
    await expect(run({ method: 'GET', org }, 'writes')).rejects.toThrow(
      ForbiddenException
    );
    await expect(run({ method: 'POST', org }, 'personal')).resolves.toBe(true);
  });

  it('checks before the path shortcuts', async () => {
    await expect(
      run({
        method: 'POST',
        path: '/integrations/provider/1/connect',
        org: member('VIEWER'),
      })
    ).rejects.toThrow(ForbiddenException);
  });

  it('ignores requests without an organization and platform admins', async () => {
    await expect(run({ method: 'POST' })).resolves.toBe(true);
    await expect(
      run({ method: 'POST', org: member('VIEWER'), user: { isSuperAdmin: true } })
    ).resolves.toBe(true);
  });
});

describe('public API role', () => {
  const request = async (
    auth: string,
    services: any[],
    headers: Record<string, string> = {}
  ) => {
    const req: any = {
      method: 'POST',
      path: '/public/v1/posts',
      query: {},
      headers: { authorization: auth, ...headers },
    };
    const [organizationService, oauthService] = services;
    await new PublicAuthMiddleware(organizationService, oauthService).use(
      req,
      {} as any,
      () => {}
    );
    return req;
  };

  it('lets an API key write', async () => {
    const req = await request('key', [
      { getOrgByApiKey: async () => ({ id: 'org', subscription: {} }) },
      {},
    ]);
    await expect(run(req)).resolves.toBe(true);
  });

  it('gives an OAuth app the role of the member who approved it', async () => {
    const oauth = (role: string) => [
      {},
      {
        getOrgByOAuthToken: async () => ({
          organization: { id: 'org', subscription: {} },
          role,
        }),
      },
    ];
    await expect(run(await request('pos_a', oauth('USER')))).resolves.toBe(true);
    await expect(run(await request('pos_a', oauth('VIEWER')))).rejects.toThrow(
      ForbiddenException
    );
  });

  describe('when the organization requires approval', () => {
    const apiKey = (requireApproval: boolean, override?: boolean) => [
      {
        getOrgByApiKey: async () => ({
          id: 'org',
          subscription: {},
          requireApproval,
        }),
        canUseSuperAdminApi: async () => true,
        getOrgByIdWithSubscription: async () => ({
          id: 'other',
          subscription: {},
          requireApproval: override,
        }),
      },
      {},
    ];

    it('makes an API key act as an Editor', async () => {
      const req = await request('key', apiKey(true));
      expect(req.org.users[0].role).toBe('USER');
      await expect(run(req)).resolves.toBe(true);
    });

    it('keeps an API key as SUPERADMIN when it is off', async () => {
      const req = await request('key', apiKey(false));
      expect(req.org.users[0].role).toBe('SUPERADMIN');
    });

    it('follows the flag of the organization the key acts as', async () => {
      const headers = { 'x-postiz-org': 'other' };
      const on = await request('key', apiKey(false, true), headers);
      expect(on.org.id).toBe('other');
      expect(on.org.users[0].role).toBe('USER');
      const off = await request('key', apiKey(true, false), headers);
      expect(off.org.id).toBe('other');
      expect(off.org.users[0].role).toBe('SUPERADMIN');
    });

    it('keeps the role of the member who approved an OAuth app', async () => {
      const oauth = (role: string) => [
        {},
        {
          getOrgByOAuthToken: async () => ({
            organization: { id: 'org', subscription: {}, requireApproval: true },
            role,
          }),
        },
      ];
      const admin = await request('pos_a', oauth('ADMIN'));
      expect(admin.org.users[0].role).toBe('ADMIN');
      const viewer = await request('pos_a', oauth('VIEWER'));
      expect(viewer.org.users[0].role).toBe('VIEWER');
    });
  });
});
