import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PostsService } from './posts.service';

// the service pulls Prisma, Redis, storage and the providers in, and the
// audit log needs none of them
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

const row = (data: Record<string, any> = {}) => ({
  id: 'p1',
  parentPostId: null,
  content: 'hello',
  publishDate: new Date('2030-01-01T10:00:00.000Z'),
  image: '[]',
  settings: '{"__type":"x"}',
  delay: 0,
  integrationId: 'int1',
  integration: { name: 'First' },
  intervalInDays: null,
  state: 'QUEUE',
  automationId: null,
  organizationId: 'org1',
  tags: [],
  ...data,
});

const build = (options: { before?: any[]; saved?: any[] } = {}) => {
  const saved = options.saved || [row()];
  const repository = {
    createOrUpdatePost: vi.fn().mockResolvedValue({ posts: saved }),
    // the first read is before the save, the second what was saved
    getAuditSnapshot: vi
      .fn()
      .mockResolvedValueOnce(options.before || [])
      .mockResolvedValue(saved),
    addAudit: vi.fn().mockResolvedValue({ id: 'a1' }),
    getAudits: vi.fn().mockResolvedValue({ audits: [], hasMore: false }),
    getAnchoredCommentsForPost: vi.fn().mockResolvedValue([]),
    countPostsOfOtherOrganizations: vi.fn().mockResolvedValue(0),
    setApprovalStatus: vi.fn().mockResolvedValue({ id: 'p1' }),
    decideApproval: vi.fn().mockResolvedValue(1),
    addApproval: vi.fn().mockResolvedValue({ id: 'a1' }),
    getApprovals: vi.fn().mockResolvedValue([]),
    getLastSubmitter: vi.fn().mockResolvedValue('u1'),
    changeState: vi.fn().mockResolvedValue(row({ state: 'ERROR' })),
    changeDate: vi.fn().mockResolvedValue({ id: 'p1' }),
    updatePost: vi.fn().mockResolvedValue(row({ state: 'PUBLISHED' })),
    deletePost: vi.fn().mockResolvedValue({ id: 'p1' }),
    getPostById: vi.fn().mockResolvedValue({
      ...row(),
      approvalStatus: 'PENDING',
      integration: { providerIdentifier: 'x' },
    }),
  };

  const temporal = {
    client: {
      getRawClient: () => ({
        workflow: {
          list: vi.fn().mockImplementation(async function* () {}),
          start: vi.fn().mockResolvedValue({}),
        },
      }),
      getWorkflowHandle: vi.fn(),
    },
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
    {
      getTeam: vi.fn().mockResolvedValue({ users: [] }),
      getRequireApproval: vi
        .fn()
        .mockResolvedValue({ requireApproval: false }),
    } as any,
    { inAppNotification: vi.fn(), sendEmail: vi.fn() } as any,
    { getUserById: vi.fn() } as any
  );

  return { service, repository };
};

const body = (type: string, value: any[], extra: Record<string, any> = {}) =>
  ({
    type,
    shortLink: false,
    date: '2030-01-01T10:00:00.000Z',
    tags: [],
    posts: [
      {
        integration: { id: 'int1' },
        group: 'g1',
        settings: { __type: 'x' },
        value,
        ...extra,
      },
    ],
  } as any);

const save = async (
  service: PostsService,
  input: any,
  actor: any = { userId: 'u1', role: 'ADMIN' }
) => {
  await service.createPost('org1', input, 'WEB' as any, false, actor);
  await flush();
};

const value = [{ id: 'p1', content: 'hello', image: [] as any[] }];

const changesOf = (repository: any) =>
  JSON.parse(repository.addAudit.mock.calls[0][0].changes);

describe('PostsService audit of a save', () => {
  it('a new post with an id made by the editor is CREATED', async () => {
    const { service, repository } = build();
    await save(service, body('schedule', value));
    expect(repository.getAuditSnapshot).toHaveBeenCalledWith(
      'org1',
      ['p1'],
      'g1'
    );
    expect(repository.addAudit).toHaveBeenCalledWith({
      organizationId: 'org1',
      postId: 'p1',
      userId: 'u1',
      action: 'CREATED',
      origin: 'WEB',
    });
  });

  it('a changed text is UPDATED with before and after, and nothing else', async () => {
    const { service, repository } = build({
      before: [row()],
      saved: [row({ content: 'bye' })],
    });
    await save(service, body('update', value));
    expect(repository.addAudit.mock.calls[0][0].action).toBe('UPDATED');
    expect(changesOf(repository)).toEqual({
      content: { before: ['hello'], after: ['bye'] },
    });
  });

  it('a comment taken out of the thread shows in the text', async () => {
    const { service, repository } = build({
      // the comment comes first, the order is taken from the parents
      before: [
        row({ id: 'c1', parentPostId: 'p1', content: 'reply' }),
        row(),
      ],
    });
    await save(service, body('update', value));
    expect(changesOf(repository).content).toEqual({
      before: ['hello', 'reply'],
      after: ['hello'],
    });
  });

  it('saving without a change keeps an empty list of changes', async () => {
    const { service, repository } = build({ before: [row()] });
    await save(service, body('update', value));
    expect(changesOf(repository)).toEqual({});
  });

  it('records only the names of the changed settings', async () => {
    const { service, repository } = build({
      before: [row({ settings: '{"__type":"x","secret":"old"}' })],
      saved: [row({ settings: '{"__type":"x","secret":"new"}' })],
    });
    await save(service, body('update', value));
    expect(changesOf(repository)).toEqual({ settings: ['secret'] });
    expect(repository.addAudit.mock.calls[0][0].changes).not.toContain('new');
  });

  it('records date, media, tags, state, channel, repeat and automation', async () => {
    const { service, repository } = build({
      before: [
        row({
          image: '[{"id":"1","path":"a.png"}]',
          tags: [{ tag: { name: 'old' } }],
          state: 'DRAFT',
        }),
      ],
      saved: [
        row({
          publishDate: new Date('2030-02-01T10:00:00.000Z'),
          image: '[{"id":"2","path":"b.png"}]',
          integrationId: 'int2',
          integration: { name: 'Second' },
          tags: [{ tag: { name: 'new' } }],
          intervalInDays: 7,
          automationId: 'auto1',
        }),
      ],
    });
    await save(service, body('schedule', value));
    expect(changesOf(repository)).toEqual({
      publishDate: {
        before: '2030-01-01T10:00:00.000Z',
        after: '2030-02-01T10:00:00.000Z',
      },
      media: { before: ['a.png'], after: ['b.png'] },
      tags: { before: ['old'], after: ['new'] },
      state: { before: 'DRAFT', after: 'QUEUE' },
      channel: { before: 'First', after: 'Second' },
      repeat: { before: null, after: 7 },
      automation: true,
    });
  });

  it('records the new wait of a comment', async () => {
    const comment = { id: 'c1', parentPostId: 'p1', content: 'reply' };
    const { service, repository } = build({
      before: [row(), row({ ...comment, delay: 1 })],
      saved: [row(), row({ ...comment, delay: 5 })],
    });
    await save(service, body('update', value));
    expect(changesOf(repository)).toEqual({
      delay: { before: [0, 1], after: [0, 5] },
    });
  });

  it('a new id of the same media is not a change', async () => {
    const { service, repository } = build({
      before: [row({ image: '[{"id":"1","path":"a.png"}]' })],
      saved: [row({ image: '[{"id":"2","path":"a.png"}]' })],
    });
    await save(service, body('update', value));
    expect(changesOf(repository)).toEqual({});
  });

  it('writes one record for each channel', async () => {
    const { service, repository } = build();
    const input = body('schedule', value);
    input.posts.push({ ...input.posts[0], group: 'g2' });
    await save(service, input);
    expect(repository.addAudit).toHaveBeenCalledTimes(2);
  });

  it('takes the origin of the caller over the creation method', async () => {
    const { service, repository } = build();
    await save(service, body('draft', value), { origin: 'CLIPPING' });
    expect(repository.addAudit.mock.calls[0][0]).toMatchObject({
      userId: undefined,
      origin: 'CLIPPING',
    });
  });

  it('a failed read of the old post still saves it', async () => {
    const { service, repository } = build();
    repository.getAuditSnapshot.mockReset().mockRejectedValue(new Error('db'));
    await save(service, body('update', value));
    expect(repository.createOrUpdatePost).toHaveBeenCalled();
    expect(repository.addAudit.mock.calls[0][0].action).toBe('UPDATED');
    expect(repository.addAudit.mock.calls[0][0].changes).toBeUndefined();
  });

  it('a failed write of the log does not fail the save', async () => {
    const { service, repository } = build();
    repository.addAudit.mockRejectedValue(new Error('db'));
    await expect(
      service.createPost('org1', body('schedule', value), 'WEB' as any)
    ).resolves.toEqual([{ postId: 'p1', integration: 'int1' }]);
  });
});

describe('PostsService audit of the other actions', () => {
  const actor = { userId: 'u1', origin: 'WEB' as const };
  const record = (action: string, extra: Record<string, any> = {}) => ({
    organizationId: 'org1',
    postId: 'p1',
    userId: 'u1',
    action,
    origin: 'WEB',
    ...extra,
  });

  it('a new date from the calendar', async () => {
    const { service, repository } = build();
    await service.changeDate(
      'org1',
      'p1',
      '2030-03-01T10:00:00.000Z',
      'update',
      actor
    );
    expect(repository.addAudit).toHaveBeenCalledWith(
      record('UPDATED', {
        changes: JSON.stringify({
          publishDate: {
            before: '2030-01-01T10:00:00.000Z',
            after: '2030-03-01T10:00:00.000Z',
          },
        }),
      })
    );
  });

  it('a new status from the public API', async () => {
    const { service, repository } = build();
    await service.changePostStatus('org1', 'p1', 'draft', { origin: 'API' });
    expect(repository.addAudit.mock.calls[0][0]).toMatchObject({
      action: 'UPDATED',
      origin: 'API',
      changes: JSON.stringify({
        state: { before: 'QUEUE', after: 'DRAFT' },
      }),
    });
  });

  it('a deletion', async () => {
    const { service, repository } = build();
    await service.deletePost('org1', 'g1', actor);
    expect(repository.addAudit).toHaveBeenCalledWith(record('DELETED'));
  });

  it('a deletion that found no post writes nothing', async () => {
    const { service, repository } = build();
    repository.deletePost.mockResolvedValue(null);
    await service.deletePost('org1', 'g1', actor);
    expect(repository.addAudit).not.toHaveBeenCalled();
  });

  it('an approval and a rejection', async () => {
    const { service, repository } = build();
    await service.approvePost('org1', 'p1', 'u1');
    await service.rejectPost('org1', 'p1', 'u1', 'no');
    expect(repository.addAudit.mock.calls.map((c) => c[0])).toEqual([
      record('APPROVED'),
      record('REJECTED'),
    ]);
  });

  it('a publication, by the system', async () => {
    const { service, repository } = build();
    const result = await service.updatePost('p1', 'r1', 'url');
    expect(result).toMatchObject({ id: 'p1', state: 'PUBLISHED' });
    expect(repository.addAudit).toHaveBeenCalledWith({
      organizationId: 'org1',
      postId: 'p1',
      action: 'PUBLISHED',
      origin: 'SYSTEM',
    });
  });

  it('a failure, without the message of the network', async () => {
    const { service, repository } = build();
    await service.changeState('p1', 'ERROR', 'token abc is invalid');
    expect(repository.addAudit).toHaveBeenCalledWith({
      organizationId: 'org1',
      postId: 'p1',
      action: 'FAILED',
      origin: 'SYSTEM',
    });
  });

  it('a failure written twice is logged once', async () => {
    const { service, repository } = build();
    repository.getPostById
      .mockResolvedValueOnce(row({ state: 'QUEUE' }))
      .mockResolvedValueOnce(row({ state: 'ERROR' }));
    await service.changeState('p1', 'ERROR', 'fetch failed');
    await service.changeState('p1', 'ERROR', 'no confirmation');
    expect(repository.addAudit).toHaveBeenCalledTimes(1);
  });

  it('a failure is logged when the previous state cannot be read', async () => {
    const { service, repository } = build();
    repository.getPostById.mockRejectedValue(new Error('db'));
    await service.changeState('p1', 'ERROR', 'x');
    expect(repository.addAudit).toHaveBeenCalledTimes(1);
  });

  it('nothing for a comment of the thread', async () => {
    const { service, repository } = build();
    repository.updatePost.mockResolvedValue(row({ parentPostId: 'p0' }));
    repository.changeState.mockResolvedValue(row({ parentPostId: 'p0' }));
    await service.updatePost('c1', 'r1', 'url');
    await service.changeState('c1', 'ERROR', 'x');
    expect(repository.addAudit).not.toHaveBeenCalled();
  });

  it('a failed write of the log does not fail the publication', async () => {
    const { service, repository } = build();
    repository.addAudit.mockRejectedValue(new Error('db'));
    await expect(
      service.updatePost('p1', 'r1', 'url')
    ).resolves.toMatchObject({ state: 'PUBLISHED' });
  });
});
