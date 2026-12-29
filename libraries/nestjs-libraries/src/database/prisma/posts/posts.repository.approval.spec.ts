import { describe, expect, it, vi } from 'vitest';
import { PostsRepository } from './posts.repository';

// the repository only needs the shape of the Prisma wrappers, not a database
vi.mock('@gitroom/nestjs-libraries/database/prisma/prisma.service', () => ({
  PrismaRepository: class {},
}));
vi.mock('@gitroom/nestjs-libraries/services/encryption.service', () => ({
  EncryptionService: class {},
  integrationEncryptedFields: [],
}));

const build = () => {
  const post = {
    findMany: vi.fn().mockResolvedValue([]),
    findFirst: vi.fn().mockResolvedValue(null),
    upsert: vi.fn().mockResolvedValue({ id: 'p1' }),
    update: vi.fn().mockResolvedValue({ id: 'p1', approvalStatus: 'APPROVED' }),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
  };
  const postApproval = {
    create: vi.fn().mockResolvedValue({ id: 'a1' }),
    findMany: vi.fn().mockResolvedValue([]),
    findFirst: vi.fn().mockResolvedValue(null),
  };
  const tagsPosts = { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) };
  const repo = new PostsRepository(
    { model: { post } } as any,
    {} as any,
    {} as any,
    {} as any,
    { model: { tagsPosts } } as any,
    {} as any,
    { model: { postApproval } } as any,
    {} as any,
    {} as any
  );
  return { repo, post, postApproval };
};

const body = {
  type: 'schedule',
  group: '',
  shortLink: false,
  tags: [],
  date: '2026-12-17T10:00:00.000Z',
  integration: { id: 'int1' },
  settings: {},
  value: [{ content: 'hello', image: [] }],
} as any;

const save = (repo: PostsRepository, ...extra: any[]) =>
  (repo.createOrUpdatePost as any)(
    'schedule',
    'org1',
    body.date,
    body,
    [],
    'API',
    undefined,
    false,
    undefined,
    ...extra
  );

describe('approval on the posts repository', () => {
  it('the missing posts sweep only takes posts that need no approval or are approved', async () => {
    const { repo, post } = build();
    await repo.searchForMissingThreeHoursPosts();
    const where = post.findMany.mock.calls[0][0].where;
    expect(where.approvalStatus).toEqual({ in: ['NOT_REQUIRED', 'APPROVED'] });
    expect(where.state).toBe('QUEUE');
  });

  it('createOrUpdatePost writes approvalStatus on create and update when given', async () => {
    const { repo, post } = build();
    await save(repo, 'PENDING');
    const args = post.upsert.mock.calls[0][0];
    expect(args.create.approvalStatus).toBe('PENDING');
    expect(args.update.approvalStatus).toBe('PENDING');
  });

  it('createOrUpdatePost leaves approvalStatus alone when not given', async () => {
    const { repo, post } = build();
    await save(repo);
    const args = post.upsert.mock.calls[0][0];
    expect('approvalStatus' in args.create).toBe(false);
    expect('approvalStatus' in args.update).toBe(false);
  });

  it('setApprovalStatus updates the post of the organization and selects only id and status', async () => {
    const { repo, post } = build();
    await repo.setApprovalStatus('org1', 'p1', 'APPROVED');
    expect(post.update).toHaveBeenCalledWith({
      where: { id: 'p1', organizationId: 'org1' },
      data: { approvalStatus: 'APPROVED' },
      select: { id: true, approvalStatus: true },
    });
  });

  it('decideApproval only moves a waiting post of the organization and returns the count', async () => {
    const { repo, post } = build();
    post.updateMany.mockResolvedValue({ count: 1 });
    expect(await repo.decideApproval('org1', 'p1', 'REJECTED')).toBe(1);
    expect(post.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', organizationId: 'org1', approvalStatus: 'PENDING' },
      data: { approvalStatus: 'REJECTED' },
    });
  });

  it('decideApproval returns 0 when the post was decided in the meantime', async () => {
    const { repo, post } = build();
    post.updateMany.mockResolvedValue({ count: 0 });
    expect(await repo.decideApproval('org1', 'p1', 'APPROVED')).toBe(0);
  });

  it('addApproval creates the history row and returns only its id', async () => {
    const { repo, postApproval } = build();
    const data = {
      postId: 'p1',
      organizationId: 'org1',
      userId: 'u1',
      decision: 'REJECTED' as const,
      comment: 'fix the CTA',
    };
    await repo.addApproval(data);
    expect(postApproval.create).toHaveBeenCalledWith({
      data,
      select: { id: true },
    });
  });

  it('getApprovals lists newest first and exposes only the user name', async () => {
    const { repo, postApproval } = build();
    await repo.getApprovals('org1', 'p1');
    expect(postApproval.findMany).toHaveBeenCalledWith({
      where: { organizationId: 'org1', postId: 'p1' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        decision: true,
        comment: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    });
  });

  it('getLastSubmitter returns the user of the last SUBMITTED row', async () => {
    const { repo, postApproval } = build();
    postApproval.findFirst.mockResolvedValue({ userId: 'u9' });
    expect(await repo.getLastSubmitter('p1')).toBe('u9');
    expect(postApproval.findFirst).toHaveBeenCalledWith({
      where: { postId: 'p1', decision: 'SUBMITTED' },
      orderBy: { createdAt: 'desc' },
      select: { userId: true },
    });
  });

  it('getLastSubmitter returns null when nobody submitted', async () => {
    const { repo } = build();
    expect(await repo.getLastSubmitter('p1')).toBeNull();
  });

  it('getPosts returns approvalStatus only when the app asks for it', async () => {
    const { repo, post } = build();
    const query = { startDate: '2026-12-01', endDate: '2026-12-31' } as any;

    await repo.getPosts('org1', query);
    expect(post.findMany.mock.calls[0][0].select.approvalStatus).toBeUndefined();

    post.findMany.mockClear();
    await repo.getPosts('org1', query, false, undefined, true);
    expect(post.findMany.mock.calls[0][0].select.approvalStatus).toBe(true);
  });
});
