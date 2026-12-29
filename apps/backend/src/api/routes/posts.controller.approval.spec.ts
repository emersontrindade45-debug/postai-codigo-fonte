import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PostsController } from './posts.controller';
import { PoliciesGuard } from '@gitroom/backend/services/auth/permissions/permissions.guard';
import {
  ApprovePostDto,
  RejectPostDto,
} from '@gitroom/nestjs-libraries/dtos/posts/post.decision.dto';

// these pull Prisma, Redis, Temporal and the AI agents in, and the routes
// only hand over to the service
vi.mock('@gitroom/nestjs-libraries/database/prisma/posts/posts.service', () => ({
  PostsService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/agent/agent.graph.service', () => ({
  AgentGraphService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/short-linking/short.link.service', () => ({
  ShortLinkService: class {},
}));
vi.mock(
  '@gitroom/backend/services/auth/permissions/permissions.service',
  () => ({ PermissionsService: class {} })
);
vi.mock('@gitroom/nestjs-libraries/services/exception.filter', () => ({
  HttpForbiddenException: class extends Error {},
}));
vi.mock('@gitroom/nestjs-libraries/sentry/initialize.sentry', () => ({
  setSentryUserContext: () => {},
}));

const build = () => {
  const service = {
    approvePost: vi
      .fn()
      .mockResolvedValue({ id: 'p1', approvalStatus: 'APPROVED' }),
    rejectPost: vi
      .fn()
      .mockResolvedValue({ id: 'p1', approvalStatus: 'REJECTED' }),
    getApprovals: vi.fn().mockResolvedValue([]),
  };
  const controller = new PostsController(
    service as any,
    {} as any,
    {} as any
  );
  return { controller, service };
};

const member = (role?: string) => ({ id: 'org1', users: [{ role }] }) as any;
const user = { id: 'u3' } as any;

describe('PostsController approve and reject', () => {
  it('denies Editors and Viewers', async () => {
    for (const role of ['USER', 'VIEWER', undefined]) {
      const { controller, service } = build();

      await expect(
        controller.approvePost(member(role), user, 'p1', { comment: 'ok' })
      ).rejects.toThrow(ForbiddenException);
      await expect(
        controller.rejectPost(member(role), user, 'p1', { comment: 'no' })
      ).rejects.toThrow(ForbiddenException);
      expect(service.approvePost).not.toHaveBeenCalled();
      expect(service.rejectPost).not.toHaveBeenCalled();
    }
  });

  it('lets Approvers, Admins and Owners decide', async () => {
    for (const role of ['APPROVER', 'ADMIN', 'SUPERADMIN']) {
      const { controller, service } = build();

      await expect(
        controller.approvePost(member(role), user, 'p1', { comment: 'ok' })
      ).resolves.toEqual({ id: 'p1', approvalStatus: 'APPROVED' });
      expect(service.approvePost).toHaveBeenCalledWith(
        'org1',
        'p1',
        'u3',
        'ok'
      );

      await expect(
        controller.rejectPost(member(role), user, 'p1', { comment: 'no' })
      ).resolves.toEqual({ id: 'p1', approvalStatus: 'REJECTED' });
      expect(service.rejectPost).toHaveBeenCalledWith(
        'org1',
        'p1',
        'u3',
        'no'
      );
    }
  });

  it('every member can read the history', async () => {
    const { controller, service } = build();

    await controller.getApprovals(member('VIEWER'), 'p1');

    expect(service.getApprovals).toHaveBeenCalledWith('org1', 'p1');
  });
});

describe('decision bodies', () => {
  const errors = async (dto: any, body: Record<string, unknown>) =>
    (await validate(plainToInstance(dto, body))).map((e) => e.property);

  it('a rejection needs a comment', async () => {
    expect(await errors(RejectPostDto, {})).toEqual(['comment']);
    expect(await errors(RejectPostDto, { comment: '' })).toEqual(['comment']);
    expect(await errors(RejectPostDto, { comment: 'x'.repeat(1001) })).toEqual(
      ['comment']
    );
    expect(await errors(RejectPostDto, { comment: 'wrong picture' })).toEqual(
      []
    );
  });

  it('a rejection comment of only spaces is refused and a real one is trimmed', async () => {
    expect(await errors(RejectPostDto, { comment: '   \n\t ' })).toEqual([
      'comment',
    ]);
    const dto = plainToInstance(RejectPostDto, { comment: '  wrong picture ' });
    expect(await validate(dto)).toEqual([]);
    expect(dto.comment).toBe('wrong picture');
    expect(await errors(RejectPostDto, { comment: 1 })).toEqual(['comment']);
  });

  it('an approval comment is optional', async () => {
    expect(await errors(ApprovePostDto, {})).toEqual([]);
    expect(await errors(ApprovePostDto, { comment: 'ok' })).toEqual([]);
    expect(await errors(ApprovePostDto, { comment: 1 })).toEqual(['comment']);
    expect(
      await errors(ApprovePostDto, { comment: 'x'.repeat(1001) })
    ).toEqual(['comment']);
  });
});

describe('PoliciesGuard on the decision routes', () => {
  const guard = new PoliciesGuard(new Reflector(), {} as any);
  const run = (handler: string, method: string, role: string) =>
    guard.canActivate({
      switchToHttp: () => ({
        getRequest: () => ({
          method,
          path: '/posts/p1/approve',
          query: {},
          org: member(role),
        }),
      }),
      getHandler: () => (PostsController.prototype as any)[handler],
    } as any);

  it('lets an Approver reach approve and reject', async () => {
    await expect(run('approvePost', 'POST', 'APPROVER')).resolves.toBe(true);
    await expect(run('rejectPost', 'POST', 'APPROVER')).resolves.toBe(true);
    await expect(run('getApprovals', 'GET', 'APPROVER')).resolves.toBe(true);
  });

  it('still blocks an Approver on the other writes', async () => {
    await expect(run('createPost', 'POST', 'APPROVER')).rejects.toThrow(
      ForbiddenException
    );
    await expect(run('createComment', 'POST', 'VIEWER')).rejects.toThrow(
      ForbiddenException
    );
  });
});

describe('PostsController changeStatus', () => {
  it('hands over the post, the status and who asked it, from the web', async () => {
    const service = { moveToStatus: vi.fn().mockResolvedValue({ id: 'p1' }) };
    const controller = new PostsController(service as any, {} as any, {} as any);

    await controller.changeStatus(member('USER'), user, 'p1', {
      status: 'schedule',
    });

    expect(service.moveToStatus).toHaveBeenCalledWith('org1', 'p1', 'schedule', {
      userId: 'u3',
      role: 'USER',
      origin: 'WEB',
    });
  });

  it('is a write: the guard blocks a Viewer and an Approver', async () => {
    const guard = new PoliciesGuard(new Reflector(), {} as any);
    for (const role of ['VIEWER', 'APPROVER']) {
      await expect(
        guard.canActivate({
          switchToHttp: () => ({
            getRequest: () => ({
              method: 'PUT',
              path: '/posts/p1/status',
              query: {},
              org: member(role),
            }),
          }),
          getHandler: () => (PostsController.prototype as any).changeStatus,
        } as any)
      ).rejects.toThrow(ForbiddenException);
    }
  });
});
