import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PostsService } from './posts.service';

// the service pulls Prisma, Redis, storage and the providers in, and the
// approval gate needs none of them
vi.mock('@gitroom/nestjs-libraries/database/prisma/posts/posts.repository', () => ({
  PostsRepository: class {},
}));
vi.mock('@gitroom/nestjs-libraries/integrations/integration.manager', () => ({
  IntegrationManager: class {},
}));
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service',
  () => ({ IntegrationService: class {} })
);
vi.mock('@gitroom/nestjs-libraries/database/prisma/media/media.service', () => ({
  MediaService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/short-linking/short.link.service', () => ({
  ShortLinkService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({}) },
}));
vi.mock('@gitroom/nestjs-libraries/openai/openai.service', () => ({
  OpenaiService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: {},
}));
vi.mock(
  '@gitroom/nestjs-libraries/integrations/refresh.integration.service',
  () => ({ RefreshIntegrationService: class {} })
);
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/automations/automation.service',
  () => ({ AutomationService: class {} })
);
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service',
  () => ({ OrganizationService: class {} })
);
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service',
  () => ({ NotificationService: class {} })
);
vi.mock('@gitroom/nestjs-libraries/database/prisma/users/users.service', () => ({
  UsersService: class {},
}));
vi.mock('@gitroom/nestjs-libraries/integrations/social.abstract', () => ({
  RefreshToken: class {},
}));
vi.mock('@gitroom/nestjs-libraries/dtos/webhooks/ssrf.safe.dispatcher', () => ({
  getSsrfSafeAxios: () => ({}),
}));
vi.mock('nestjs-temporal-core', () => ({ TemporalService: class {} }));
vi.mock('sharp', () => ({ default: () => ({}) }));
vi.mock('@sentry/nestjs', () => ({ metrics: { count: () => {} } }));

// lets the workflow call that createPost does not await settle
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const build = (
  options: {
    requireApproval?: boolean;
    post?: Record<string, any>;
    running?: string[];
  } = {}
) => {
  const repository = {
    createOrUpdatePost: vi
      .fn()
      .mockResolvedValue({ posts: [{ id: 'p1', state: 'QUEUE' }] }),
    getAnchoredCommentsForPost: vi.fn().mockResolvedValue([]),
    countPostsOfOtherOrganizations: vi.fn().mockResolvedValue(0),
    setApprovalStatus: vi.fn().mockResolvedValue({ id: 'p1' }),
    decideApproval: vi.fn().mockResolvedValue(1),
    addApproval: vi.fn().mockResolvedValue({ id: 'a1' }),
    addAudit: vi.fn().mockResolvedValue({ id: 'a2' }),
    getAuditSnapshot: vi.fn().mockResolvedValue([]),
    getApprovals: vi.fn().mockResolvedValue([]),
    getLastSubmitter: vi.fn().mockResolvedValue('u1'),
    changeState: vi.fn().mockResolvedValue({}),
    changeDate: vi.fn().mockResolvedValue({ date: 'new' }),
    getPostById: vi.fn().mockResolvedValue({
      id: 'p1',
      state: 'QUEUE',
      approvalStatus: 'NOT_REQUIRED',
      integration: { providerIdentifier: 'x' },
      ...(options.post || {}),
    }),
  };

  const terminate = vi.fn().mockResolvedValue(undefined);
  const workflow = {
    list: vi.fn().mockImplementation(async function* () {
      for (const workflowId of options.running || []) {
        yield { workflowId };
      }
    }),
    start: vi.fn().mockResolvedValue({}),
  };
  const temporal = {
    client: {
      getRawClient: () => ({ workflow }),
      getWorkflowHandle: vi.fn().mockResolvedValue({
        describe: async () => ({ status: { name: 'RUNNING' } }),
        terminate,
      }),
    },
  };

  const organizationService = {
    getTeam: vi.fn().mockResolvedValue({ users: [{ user: { id: 'u1' } }] }),
    getRequireApproval: vi
      .fn()
      .mockResolvedValue({ requireApproval: !!options.requireApproval }),
  };

  const notificationService = {
    inAppNotification: vi.fn().mockResolvedValue(undefined),
    sendEmail: vi.fn().mockResolvedValue(undefined),
  };
  const usersService = {
    getUserById: vi
      .fn()
      .mockResolvedValue({ email: 'author@test.com', sendInfoEmails: true }),
  };

  const service = new PostsService(
    repository as any,
    { getSocialIntegration: () => ({}) } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    temporal as any,
    {} as any,
    {} as any,
    organizationService as any,
    notificationService as any,
    usersService as any
  );

  return {
    service,
    repository,
    workflow,
    terminate,
    organizationService,
    notificationService,
    usersService,
  };
};

const body = (type: string) =>
  ({
    type,
    shortLink: false,
    date: '2030-01-01T10:00:00',
    tags: [],
    posts: [
      {
        integration: { id: 'int1' },
        group: 'g1',
        settings: { __type: 'x' },
        value: [{ content: 'hello', image: [] }],
      },
    ],
  } as any);

describe('PostsService createPost approval', () => {
  it('a post scheduled by an Editor waits for approval', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });

    await service.createPost('org1', body('schedule'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe('PENDING');
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u1',
      decision: 'SUBMITTED',
    });
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('a post published now by an Editor waits for approval too', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });

    await service.createPost('org1', body('now'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe('PENDING');
    expect(repository.addApproval.mock.calls[0][0].decision).toBe('SUBMITTED');
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('a post scheduled by an Admin is approved and published', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });

    await service.createPost('org1', body('schedule'), 'WEB' as any, false, {
      userId: 'u2',
      role: 'ADMIN',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe('APPROVED');
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u2',
      decision: 'APPROVED',
    });
    expect(workflow.start).toHaveBeenCalledTimes(1);
    expect(workflow.start.mock.calls[0][1].workflowId).toBe('post_p1');
  });

  it('a post created without an actor (MCP, autopost) waits for approval', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });

    await service.createPost('org1', body('schedule'), 'MCP' as any);
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe('PENDING');
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: undefined,
      decision: 'SUBMITTED',
    });
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('without the requirement the post is published and has no history', async () => {
    const { service, repository, workflow } = build({ requireApproval: false });

    await service.createPost('org1', body('schedule'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe(
      'NOT_REQUIRED'
    );
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(workflow.start).toHaveBeenCalledTimes(1);
  });

  it('a draft gets no approval status and no workflow', async () => {
    const { service, repository, workflow, organizationService } = build({
      requireApproval: true,
    });
    repository.createOrUpdatePost.mockResolvedValue({
      posts: [{ id: 'p1', state: 'DRAFT' }],
    });

    await service.createPost('org1', body('draft'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBeUndefined();
    expect(organizationService.getRequireApproval).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('resolves the approval once for several channels', async () => {
    const { service, repository, organizationService } = build({
      requireApproval: true,
    });
    const twoChannels = body('schedule');
    twoChannels.posts.push({ ...twoChannels.posts[0], group: 'g2' });

    await service.createPost('org1', twoChannels, 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(organizationService.getRequireApproval).toHaveBeenCalledTimes(1);
    expect(repository.createOrUpdatePost).toHaveBeenCalledTimes(2);
    expect(repository.addApproval).toHaveBeenCalledTimes(2);
  });

  it.each([[undefined], ['x']])(
    'a post saved by an Editor with the type %s waits for approval',
    async (type) => {
      const { service, repository, workflow } = build({
        requireApproval: true,
      });

      await service.createPost('org1', body(type as any), 'API' as any, false, {
        userId: 'u1',
        role: 'USER',
      });
      await flush();

      expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe('PENDING');
      expect(repository.addApproval).toHaveBeenCalledWith({
        postId: 'p1',
        organizationId: 'org1',
        userId: 'u1',
        decision: 'SUBMITTED',
      });
      expect(workflow.start).not.toHaveBeenCalled();
    }
  );

  it('a failing history write does not stop the workflow of an approved post', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });
    repository.addApproval.mockRejectedValue(new Error('db down'));

    const result = await service.createPost(
      'org1',
      body('schedule'),
      'WEB' as any,
      false,
      { userId: 'u2', role: 'ADMIN' }
    );
    await flush();

    expect(result).toEqual([{ postId: 'p1', integration: 'int1' }]);
    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBe('APPROVED');
    expect(workflow.start).toHaveBeenCalledTimes(1);
    expect(workflow.start.mock.calls[0][1].workflowId).toBe('post_p1');
  });
});

describe('PostsService createPost update type approval', () => {
  const saved = (row: Record<string, any>) => ({
    posts: [{ id: 'p1', state: 'QUEUE', ...row }],
  });

  it.each([['APPROVED'], ['NOT_REQUIRED'], ['REJECTED']])(
    'an Editor updating a queued %s post sends it back to waiting',
    async (approvalStatus) => {
      const { service, repository, workflow, terminate } = build({
        requireApproval: true,
        running: ['post_p1'],
      });
      repository.createOrUpdatePost.mockResolvedValue(
        saved({ approvalStatus })
      );

      await service.createPost('org1', body('update'), 'WEB' as any, false, {
        userId: 'u1',
        role: 'USER',
      });
      await flush();

      expect(repository.createOrUpdatePost.mock.calls[0][0]).toBe('update');
      expect(repository.createOrUpdatePost.mock.calls[0][9]).toBeUndefined();
      expect(repository.setApprovalStatus).toHaveBeenCalledTimes(1);
      expect(repository.setApprovalStatus).toHaveBeenCalledWith(
        'org1',
        'p1',
        'PENDING'
      );
      expect(repository.addApproval).toHaveBeenCalledTimes(1);
      expect(repository.addApproval).toHaveBeenCalledWith({
        postId: 'p1',
        organizationId: 'org1',
        userId: 'u1',
        decision: 'SUBMITTED',
      });
      expect(terminate).toHaveBeenCalledTimes(1);
      expect(workflow.start).not.toHaveBeenCalled();
    }
  );

  it('a new post saved by an Editor with the update type waits for approval', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });
    repository.createOrUpdatePost.mockResolvedValue(
      saved({ approvalStatus: 'NOT_REQUIRED' })
    );

    await service.createPost('org1', body('update'), 'API' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'PENDING'
    );
    expect(repository.addApproval.mock.calls[0][0].decision).toBe('SUBMITTED');
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('a post already waiting gets no second history row', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    repository.createOrUpdatePost.mockResolvedValue(
      saved({ approvalStatus: 'PENDING' })
    );

    await service.createPost('org1', body('update'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('a published post is left untouched', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    repository.createOrUpdatePost.mockResolvedValue(
      saved({ state: 'PUBLISHED', approvalStatus: 'APPROVED' })
    );

    await service.createPost('org1', body('update'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('without the requirement an update has no approval calls', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: false,
      running: ['post_p1'],
    });
    repository.createOrUpdatePost.mockResolvedValue(
      saved({ approvalStatus: 'NOT_REQUIRED' })
    );

    await service.createPost('org1', body('update'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBeUndefined();
    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('an Admin updating an approved post keeps it approved', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    repository.createOrUpdatePost.mockResolvedValue(
      saved({ approvalStatus: 'APPROVED' })
    );

    await service.createPost('org1', body('update'), 'WEB' as any, false, {
      userId: 'u2',
      role: 'ADMIN',
    });
    await flush();

    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBeUndefined();
    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });
});

describe('PostsService changePostStatus approval', () => {
  it('an Admin scheduling a post approves it and starts the workflow', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });

    const result = await service.changePostStatus('org1', 'p1', 'schedule', {
      userId: 'u2',
      role: 'SUPERADMIN',
    });

    expect(result).toEqual({ id: 'p1', state: 'QUEUE' });
    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'APPROVED'
    );
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u2',
      decision: 'APPROVED',
    });
    expect(workflow.start).toHaveBeenCalledTimes(1);
  });

  it('an Editor scheduling a post leaves it waiting for approval', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });

    await service.changePostStatus('org1', 'p1', 'schedule', {
      userId: 'u1',
      role: 'USER',
    });

    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'PENDING'
    );
    expect(repository.addApproval.mock.calls[0][0].decision).toBe('SUBMITTED');
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('without the requirement a post still waiting for a decision stays blocked', async () => {
    const { service, repository, workflow } = build({
      requireApproval: false,
      post: { approvalStatus: 'PENDING', state: 'DRAFT' },
    });

    await service.changePostStatus('org1', 'p1', 'schedule', {
      userId: 'u1',
      role: 'USER',
    });

    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('without the requirement scheduling a post starts the workflow once', async () => {
    const { service, repository, workflow, organizationService } = build({
      requireApproval: false,
      post: { approvalStatus: 'NOT_REQUIRED', state: 'DRAFT' },
    });

    const result = await service.changePostStatus('org1', 'p1', 'schedule', {
      userId: 'u1',
      role: 'USER',
    });

    expect(result).toEqual({ id: 'p1', state: 'QUEUE' });
    expect(organizationService.getRequireApproval).toHaveBeenCalledWith('org1');
    expect(repository.changeState).toHaveBeenCalledWith('p1', 'QUEUE');
    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(workflow.start).toHaveBeenCalledTimes(1);
    expect(workflow.start.mock.calls[0][1].workflowId).toBe('post_p1');
  });

  it('a failing history write does not stop an Admin scheduling a post', async () => {
    const { service, repository, workflow } = build({ requireApproval: true });
    repository.addApproval.mockRejectedValue(new Error('db down'));

    await service.changePostStatus('org1', 'p1', 'schedule', {
      userId: 'u2',
      role: 'ADMIN',
    });

    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'APPROVED'
    );
    expect(workflow.start).toHaveBeenCalledTimes(1);
  });

  it('moving to draft does not touch the approval status', async () => {
    const { service, repository, organizationService } = build({
      requireApproval: true,
    });

    await service.changePostStatus('org1', 'p1', 'draft', {
      userId: 'u1',
      role: 'USER',
    });

    expect(organizationService.getRequireApproval).not.toHaveBeenCalled();
    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
  });
});

describe('PostsService changeDate approval', () => {
  it('a queued post waiting for approval does not start when its date changes', async () => {
    const { service, workflow } = build({
      post: { approvalStatus: 'PENDING', state: 'QUEUE' },
    });

    await service.changeDate('org1', 'p1', '2030-01-01T10:00:00', 'update');

    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('an approved queued post starts again when its date changes', async () => {
    const { service, workflow } = build({
      post: { approvalStatus: 'APPROVED', state: 'QUEUE' },
    });

    await service.changeDate('org1', 'p1', '2030-01-01T10:00:00', 'update');

    expect(workflow.start).toHaveBeenCalledTimes(1);
  });
});

describe('PostsService out-of-band updates approval', () => {
  const stubUpdate = (
    service: PostsService,
    repository: ReturnType<typeof build>['repository'],
    approvalStatus: string
  ) => {
    // the update keeps the stored status, the saved row carries it back
    repository.createOrUpdatePost.mockResolvedValue({
      posts: [{ id: 'p1', state: 'QUEUE', approvalStatus }],
    });
    vi.spyOn(service, 'getPostsRecursively').mockResolvedValue([
      {
        id: 'p1',
        parentPostId: null,
        state: 'QUEUE',
        approvalStatus,
        publishDate: new Date('2030-01-01T10:00:00Z'),
        settings: '{}',
        image: '[]',
        content: 'hello',
        delay: 0,
        group: 'g1',
        integration: { id: 'int1', providerIdentifier: 'x' },
        tags: [],
      } as any,
    ]);
    vi.spyOn(service, 'validatePosts').mockResolvedValue([
      {
        valid: true,
        errors: true,
        emptyContent: false,
        tooLong: false,
      } as any,
    ]);
  };

  it('settings changed by an Editor on an approved post go back to waiting', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    stubUpdate(service, repository, 'APPROVED');

    const result = await service.updatePostSettings(
      'org1',
      'p1',
      { a: 1 },
      'MCP' as any,
      { userId: 'u1', role: 'USER' }
    );

    expect(result).toEqual({
      postId: 'p1',
      publishDate: '2030-01-01T10:00:00',
    });
    expect(repository.createOrUpdatePost.mock.calls[0][0]).toBe('update');
    expect(repository.createOrUpdatePost.mock.calls[0][9]).toBeUndefined();
    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'PENDING'
    );
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u1',
      decision: 'SUBMITTED',
    });
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('attachments changed by an Editor on an approved post go back to waiting', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    stubUpdate(service, repository, 'APPROVED');

    await service.updatePostAttachments('org1', 'p1', [], 'MCP' as any, {
      userId: 'u1',
      role: 'USER',
    });

    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'PENDING'
    );
    expect(repository.addApproval.mock.calls[0][0].decision).toBe('SUBMITTED');
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('an Admin changing an approved post keeps it approved', async () => {
    const { service, repository, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    stubUpdate(service, repository, 'APPROVED');

    await service.updatePostSettings('org1', 'p1', {}, 'MCP' as any, {
      userId: 'u2',
      role: 'ADMIN',
    });

    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
  });

  it('a post scheduled before the requirement goes to waiting when an Editor changes it', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: true,
      running: ['post_p1'],
    });
    stubUpdate(service, repository, 'NOT_REQUIRED');

    const result = await service.updatePostSettings(
      'org1',
      'p1',
      {},
      'MCP' as any,
      { userId: 'u1', role: 'USER' }
    );

    expect(result).toEqual({
      postId: 'p1',
      publishDate: '2030-01-01T10:00:00',
    });
    expect(repository.setApprovalStatus).toHaveBeenCalledTimes(1);
    expect(repository.setApprovalStatus).toHaveBeenCalledWith(
      'org1',
      'p1',
      'PENDING'
    );
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u1',
      decision: 'SUBMITTED',
    });
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('without the requirement a post that never needed approval is left alone', async () => {
    const { service, repository, workflow, terminate } = build({
      requireApproval: false,
      running: ['post_p1'],
    });
    stubUpdate(service, repository, 'NOT_REQUIRED');

    await service.updatePostSettings('org1', 'p1', {}, 'MCP' as any, {
      userId: 'u1',
      role: 'USER',
    });

    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });
});

describe('PostsService approve and reject', () => {
  const pending = (extra: Record<string, any> = {}) => ({
    post: {
      parentPostId: null,
      approvalStatus: 'PENDING',
      publishDate: new Date('2030-01-01T10:00:00Z'),
      ...extra,
    },
  });

  it('approving a waiting post records the decision and starts the workflow', async () => {
    const { service, repository, workflow } = build(pending());

    const result = await service.approvePost('org1', 'p1', 'u3', 'looks good');

    expect(result).toEqual({ id: 'p1', approvalStatus: 'APPROVED' });
    expect(repository.getPostById).toHaveBeenCalledWith('p1', 'org1');
    expect(repository.decideApproval).toHaveBeenCalledWith(
      'org1',
      'p1',
      'APPROVED'
    );
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u3',
      decision: 'APPROVED',
      comment: 'looks good',
    });
    expect(workflow.start).toHaveBeenCalledTimes(1);
    expect(workflow.start.mock.calls[0][0]).toBe('postWorkflowV115');
    expect(workflow.start.mock.calls[0][1].workflowId).toBe('post_p1');
    expect(workflow.start.mock.calls[0][1].args).toEqual([
      { taskQueue: 'x', postId: 'p1', organizationId: 'org1' },
    ]);
  });

  it('approving a post whose date already passed still starts the workflow', async () => {
    const { service, workflow } = build(
      pending({ publishDate: new Date('2020-01-01T10:00:00Z') })
    );

    await service.approvePost('org1', 'p1', 'u3');

    expect(workflow.start).toHaveBeenCalledTimes(1);
  });

  it('approving a waiting draft records the decision without queueing it', async () => {
    const { service, repository, workflow } = build(
      pending({ state: 'DRAFT' })
    );

    await service.approvePost('org1', 'p1', 'u3');

    expect(repository.decideApproval).toHaveBeenCalledWith(
      'org1',
      'p1',
      'APPROVED'
    );
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('approving a post that is not waiting fails', async () => {
    const { service, repository, workflow } = build(
      pending({ approvalStatus: 'APPROVED' })
    );

    await expect(service.approvePost('org1', 'p1', 'u3')).rejects.toThrow(
      BadRequestException
    );
    expect(repository.decideApproval).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('a post of another organization is not found', async () => {
    const { service, repository, workflow } = build(pending());
    repository.getPostById.mockResolvedValue(null);

    await expect(service.approvePost('org2', 'p1', 'u3')).rejects.toThrow(
      NotFoundException
    );
    await expect(
      service.rejectPost('org2', 'p1', 'u3', 'no')
    ).rejects.toThrow(NotFoundException);
    expect(repository.getPostById).toHaveBeenCalledWith('p1', 'org2');
    expect(repository.decideApproval).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('a deleted post is not found', async () => {
    const { service, repository } = build(
      pending({ deletedAt: new Date('2026-01-01T10:00:00Z') })
    );

    await expect(service.approvePost('org1', 'p1', 'u3')).rejects.toThrow(
      NotFoundException
    );
    expect(repository.decideApproval).not.toHaveBeenCalled();
  });

  it('a comment cannot be decided on its own', async () => {
    const { service, repository } = build(pending({ parentPostId: 'p0' }));

    await expect(service.approvePost('org1', 'p1', 'u3')).rejects.toThrow(
      BadRequestException
    );
    await expect(
      service.rejectPost('org1', 'p1', 'u3', 'no')
    ).rejects.toThrow(BadRequestException);
    expect(repository.decideApproval).not.toHaveBeenCalled();
  });

  it('rejecting records the comment, stops the workflow and never starts one', async () => {
    const { service, repository, workflow, terminate } = build({
      ...pending(),
      running: ['post_p1'],
    });

    const result = await service.rejectPost(
      'org1',
      'p1',
      'u3',
      'wrong picture'
    );

    expect(result).toEqual({ id: 'p1', approvalStatus: 'REJECTED' });
    expect(repository.decideApproval).toHaveBeenCalledWith(
      'org1',
      'p1',
      'REJECTED'
    );
    expect(repository.addApproval).toHaveBeenCalledWith({
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u3',
      decision: 'REJECTED',
      comment: 'wrong picture',
    });
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('rejecting a post that is not waiting fails', async () => {
    const { service, repository } = build(
      pending({ approvalStatus: 'REJECTED' })
    );

    await expect(
      service.rejectPost('org1', 'p1', 'u3', 'again')
    ).rejects.toThrow(BadRequestException);
    expect(repository.addApproval).not.toHaveBeenCalled();
  });

  it('approving a post decided in the meantime fails without history or workflow', async () => {
    const { service, repository, workflow, terminate } = build({
      ...pending(),
      running: ['post_p1'],
    });
    repository.decideApproval.mockResolvedValue(0);

    await expect(service.approvePost('org1', 'p1', 'u3')).rejects.toThrow(
      'Post is not waiting for approval'
    );
    expect(repository.decideApproval).toHaveBeenCalledWith(
      'org1',
      'p1',
      'APPROVED'
    );
    expect(repository.setApprovalStatus).not.toHaveBeenCalled();
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('rejecting a post decided in the meantime fails without history or workflow', async () => {
    const { service, repository, workflow, terminate } = build({
      ...pending(),
      running: ['post_p1'],
    });
    repository.decideApproval.mockResolvedValue(0);

    await expect(
      service.rejectPost('org1', 'p1', 'u3', 'too late')
    ).rejects.toThrow(BadRequestException);
    expect(repository.decideApproval).toHaveBeenCalledWith(
      'org1',
      'p1',
      'REJECTED'
    );
    expect(repository.addApproval).not.toHaveBeenCalled();
    expect(terminate).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('the history is read only for a post of the organization', async () => {
    const { service, repository } = build(pending());
    const history = [
      {
        id: 'a1',
        decision: 'SUBMITTED',
        comment: null,
        createdAt: new Date('2026-01-01T10:00:00Z'),
        user: { name: 'Ana' },
      },
    ];
    repository.getApprovals.mockResolvedValue(history);

    await expect(service.getApprovals('org1', 'p1')).resolves.toEqual(history);
    expect(repository.getApprovals).toHaveBeenCalledWith('org1', 'p1');

    repository.getPostById.mockResolvedValue(null);
    repository.getApprovals.mockClear();
    await expect(service.getApprovals('org2', 'p1')).rejects.toThrow(
      NotFoundException
    );
    expect(repository.getApprovals).not.toHaveBeenCalled();
  });
});

describe('PostsService approval notifications', () => {
  const pending = { post: { approvalStatus: 'PENDING' } };

  it('approving tells the organization and emails the author', async () => {
    const { service, notificationService } = build(pending);
    await service.approvePost('o1', 'p1', 'u2');
    await flush();

    expect(notificationService.inAppNotification).toHaveBeenCalledTimes(1);
    expect(notificationService.sendEmail).toHaveBeenCalledWith(
      'author@test.com',
      'Um post foi aprovado',
      expect.any(String)
    );
  });

  it('rejecting emails the comment escaped', async () => {
    const { service, notificationService } = build(pending);
    await service.rejectPost('o1', 'p1', 'u2', '<b>fix</b>');
    await flush();

    const html = notificationService.sendEmail.mock.calls[0][2];
    expect(html).toContain('&lt;b&gt;fix&lt;/b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('does not email an author who turned the emails off', async () => {
    const { service, notificationService, usersService } = build(pending);
    usersService.getUserById.mockResolvedValue({
      email: 'author@test.com',
      sendInfoEmails: false,
    });
    await service.approvePost('o1', 'p1', 'u2');
    await flush();

    expect(notificationService.inAppNotification).toHaveBeenCalledTimes(1);
    expect(notificationService.sendEmail).not.toHaveBeenCalled();
  });

  it('only tells the organization when nobody submitted', async () => {
    const { service, repository, notificationService } = build(pending);
    repository.getLastSubmitter.mockResolvedValue(null);
    await service.approvePost('o1', 'p1', 'u2');
    await flush();

    expect(notificationService.inAppNotification).toHaveBeenCalledTimes(1);
    expect(notificationService.sendEmail).not.toHaveBeenCalled();
  });

  it('a failing email does not fail the approval', async () => {
    const { service, notificationService } = build(pending);
    notificationService.sendEmail.mockRejectedValue(new Error('down'));

    await expect(service.approvePost('o1', 'p1', 'u2')).resolves.toEqual({
      id: 'p1',
      approvalStatus: 'APPROVED',
    });
    await flush();
  });

  it('tells the organization when a post starts waiting', async () => {
    const { service, notificationService } = build({ requireApproval: true });
    await service.createPost('o1', body('schedule'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(notificationService.inAppNotification).toHaveBeenCalledTimes(1);
    expect(notificationService.sendEmail).not.toHaveBeenCalled();
  });

  it('does not tell again while the post is still waiting', async () => {
    const { service, repository, notificationService } = build({
      requireApproval: true,
    });
    repository.getApprovals.mockResolvedValue([{ decision: 'SUBMITTED' }]);
    await service.createPost('o1', body('schedule'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'USER',
    });
    await flush();

    expect(notificationService.inAppNotification).not.toHaveBeenCalled();
  });

  it('an admin publishing directly notifies nobody', async () => {
    const { service, notificationService } = build({ requireApproval: true });
    await service.createPost('o1', body('schedule'), 'WEB' as any, false, {
      userId: 'u1',
      role: 'ADMIN',
    });
    await flush();

    expect(notificationService.inAppNotification).not.toHaveBeenCalled();
  });

  it('does not email an author who left the organization', async () => {
    const { service, organizationService, notificationService } =
      build(pending);
    organizationService.getTeam.mockResolvedValue({ users: [] });
    await service.approvePost('o1', 'p1', 'u2');
    await flush();

    expect(notificationService.sendEmail).not.toHaveBeenCalled();
  });

  it('keeps the line breaks of the comment in the email', async () => {
    const { service, notificationService } = build(pending);
    await service.rejectPost('o1', 'p1', 'u2', 'one\ntwo');
    await flush();

    expect(notificationService.sendEmail.mock.calls[0][2]).toContain(
      'one<br />two'
    );
  });
});

describe('PostsService moveToStatus', () => {
  const editor = { userId: 'u1', role: 'USER' };

  it('schedules a draft with a future date', async () => {
    const { service, repository, workflow } = build({
      post: {
        state: 'DRAFT',
        publishDate: new Date('2999-01-01T10:00:00Z'),
        deletedAt: null,
        parentPostId: null,
      },
    });

    const result = await service.moveToStatus('org1', 'p1', 'schedule', editor);

    expect(result).toEqual({ id: 'p1', state: 'QUEUE' });
    expect(repository.changeState).toHaveBeenCalledWith('p1', 'QUEUE');
    expect(workflow.start).toHaveBeenCalledTimes(1);
  });

  it('refuses to schedule a draft whose date already passed', async () => {
    const { service, repository, workflow } = build({
      post: {
        state: 'DRAFT',
        publishDate: new Date('2000-01-01T10:00:00Z'),
        deletedAt: null,
        parentPostId: null,
      },
    });

    await expect(
      service.moveToStatus('org1', 'p1', 'schedule', editor)
    ).rejects.toThrow(BadRequestException);
    expect(repository.changeState).not.toHaveBeenCalled();
    expect(workflow.start).not.toHaveBeenCalled();
  });

  it('refuses a published or a failed post, so it is never sent again', async () => {
    for (const state of ['PUBLISHED', 'ERROR']) {
      const { service, repository, workflow } = build({
        post: { state, deletedAt: null, parentPostId: null },
      });

      await expect(
        service.moveToStatus('org1', 'p1', 'schedule', editor)
      ).rejects.toThrow(BadRequestException);
      expect(repository.changeState).not.toHaveBeenCalled();
      expect(workflow.start).not.toHaveBeenCalled();
    }
  });

  it('refuses a post waiting for approval or rejected', async () => {
    for (const approvalStatus of ['PENDING', 'REJECTED']) {
      const { service, repository } = build({
        post: {
          state: 'QUEUE',
          approvalStatus,
          publishDate: new Date('2999-01-01T10:00:00Z'),
          deletedAt: null,
          parentPostId: null,
        },
      });

      await expect(
        service.moveToStatus('org1', 'p1', 'schedule', editor)
      ).rejects.toThrow(BadRequestException);
      expect(repository.changeState).not.toHaveBeenCalled();
    }
  });

  it('does not find a comment of a thread or a deleted post', async () => {
    for (const post of [
      { parentPostId: 'p0', deletedAt: null },
      { parentPostId: null, deletedAt: new Date() },
    ]) {
      const { service, repository } = build({ post });

      await expect(
        service.moveToStatus('org1', 'p1', 'schedule', editor)
      ).rejects.toThrow(NotFoundException);
      expect(repository.changeState).not.toHaveBeenCalled();
    }
  });
});
