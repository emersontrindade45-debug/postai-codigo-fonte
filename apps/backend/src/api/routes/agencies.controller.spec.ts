import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { AgenciesController } from './agencies.controller';

vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/agencies/agencies.service',
  () => ({ AgenciesService: class {} })
);

describe('AgenciesController', () => {
  it('refuses to approve or decline for a user that is not a platform admin', async () => {
    const approveOrDecline = vi.fn();
    const controller = new AgenciesController({ approveOrDecline } as any);

    await expect(
      controller.approveOrDecline(
        { isSuperAdmin: false, email: 'a@b.c' } as any,
        'agency1',
        'approve'
      )
    ).rejects.toThrow('Unauthorized');
    expect(approveOrDecline).not.toHaveBeenCalled();
  });

  it('refuses an action that is not approve or decline', async () => {
    const approveOrDecline = vi.fn();
    const controller = new AgenciesController({ approveOrDecline } as any);

    await expect(
      controller.approveOrDecline(
        { isSuperAdmin: true, email: 'a@b.c' } as any,
        'agency1',
        'delete'
      )
    ).rejects.toThrow('Invalid action');
    expect(approveOrDecline).not.toHaveBeenCalled();
  });

  it('lets a platform admin approve and decline', async () => {
    const approveOrDecline = vi.fn().mockResolvedValue(undefined);
    const controller = new AgenciesController({ approveOrDecline } as any);
    const admin = { isSuperAdmin: true, email: 'a@b.c' } as any;

    await controller.approveOrDecline(admin, 'agency1', 'approve');
    await controller.approveOrDecline(admin, 'agency2', 'decline');

    expect(approveOrDecline.mock.calls).toEqual([
      ['a@b.c', 'approve', 'agency1'],
      ['a@b.c', 'decline', 'agency2'],
    ]);
  });

  it('answers an empty object when the user has no agency yet', async () => {
    const controller = new AgenciesController({
      getAgencyByUser: vi.fn().mockResolvedValue(null),
    } as any);

    expect(await controller.getSelf({ id: 'u1' } as any)).toEqual({});
  });
});
