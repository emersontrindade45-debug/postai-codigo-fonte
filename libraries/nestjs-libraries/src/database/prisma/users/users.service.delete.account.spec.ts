import { describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';

const build = (
  role: Role,
  start = vi.fn().mockResolvedValue(undefined),
  app: false | { id: string } = false
) => {
  const organizations = {
    getOrgsByUserId: vi
      .fn()
      .mockResolvedValue([{ id: 'org', users: [{ role }] }]),
    getTeam: vi.fn().mockResolvedValue({
      users: [{ user: { id: 'me' }, role }],
    }),
    deleteOrganization: vi.fn(),
    deleteTeamMember: vi.fn(),
  };
  const users = { deleteAccount: vi.fn() };
  const oauth = {
    getApp: vi.fn().mockResolvedValue(app),
    deleteApp: vi.fn(),
  };
  const service = new UsersService(
    users as any,
    organizations as any,
    { deleteIntegrationsForAccount: vi.fn() } as any,
    {} as any,
    { startOrganizationFilesRemoval: start } as any,
    oauth as any
  );
  return { service, start, users, organizations, oauth };
};

describe('UsersService.deleteAccount files', () => {
  it('starts removing the files of an organization it deletes', async () => {
    const { service, start, organizations } = build(Role.SUPERADMIN);

    await service.deleteAccount('me');

    expect(organizations.deleteOrganization).toHaveBeenCalledWith('org');
    expect(start).toHaveBeenCalledWith('org');
  });

  it('leaves the files of an organization the user only belongs to', async () => {
    const { service, start } = build(Role.USER);

    await service.deleteAccount('me');

    expect(start).not.toHaveBeenCalled();
  });

  it('still deletes the account when the removal cannot be started', async () => {
    const { service, users } = build(
      Role.SUPERADMIN,
      vi.fn().mockRejectedValue(new Error('temporal down'))
    );

    await service.deleteAccount('me');

    expect(users.deleteAccount).toHaveBeenCalledWith('me');
  });
});

describe('UsersService.deleteAccount OAuth app', () => {
  const start = () => vi.fn().mockResolvedValue(undefined);

  it('deletes the app of an organization it deletes, revoking who uses it', async () => {
    const { service, oauth } = build(Role.SUPERADMIN, start(), { id: 'app' });

    await service.deleteAccount('me');

    expect(oauth.deleteApp).toHaveBeenCalledWith('org');
  });

  it('does not fail for an organization without an app', async () => {
    const { service, oauth, users } = build(Role.SUPERADMIN);

    await service.deleteAccount('me');

    expect(oauth.deleteApp).not.toHaveBeenCalled();
    expect(users.deleteAccount).toHaveBeenCalledWith('me');
  });

  it('keeps the app of an organization the user only belongs to', async () => {
    const { service, oauth } = build(Role.USER, start(), { id: 'app' });

    await service.deleteAccount('me');

    expect(oauth.deleteApp).not.toHaveBeenCalled();
  });
});
