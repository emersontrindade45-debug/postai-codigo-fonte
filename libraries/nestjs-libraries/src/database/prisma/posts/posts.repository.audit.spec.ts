import { describe, expect, it, vi } from 'vitest';
import { PostsRepository } from './posts.repository';

vi.mock('@gitroom/nestjs-libraries/database/prisma/prisma.service', () => ({
  PrismaRepository: class {},
}));

const build = () => {
  const post = { findMany: vi.fn().mockResolvedValue([]) };
  const postAudit = {
    create: vi.fn().mockResolvedValue({ id: 'a1' }),
    findMany: vi.fn().mockResolvedValue([]),
  };
  const repo = new PostsRepository(
    { model: { post } } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    { model: { postAudit } } as any,
    {} as any
  );
  return { repo, post, postAudit };
};

describe('PostsRepository audit', () => {
  it('writes a record and returns only its id', async () => {
    const { repo, postAudit } = build();
    const data = {
      organizationId: 'org1',
      postId: 'p1',
      userId: 'u1',
      action: 'CREATED' as const,
      origin: 'WEB' as const,
    };
    await repo.addAudit(data);
    expect(postAudit.create).toHaveBeenCalledWith({
      data,
      select: { id: true },
    });
  });

  it('lists only the organization, newest first, without credentials', async () => {
    const { repo, postAudit } = build();
    await repo.getAudits('org1', 2);
    const query = postAudit.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ organizationId: 'org1' });
    expect(query.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(query.skip).toBe(40);
    expect(query.take).toBe(21);
    expect(query.select.user).toEqual({ select: { name: true, email: true } });
    expect(query.select.post.select.integration).toEqual({
      select: { name: true },
    });
  });

  it('tells if there are more records', async () => {
    const { repo, postAudit } = build();
    postAudit.findMany.mockResolvedValue(
      Array.from({ length: 21 }, (_, i) => ({
        id: String(i),
        post: { content: 'a'.repeat(1000) },
      }))
    );
    const result = await repo.getAudits('org1', 0);
    expect(result.audits).toHaveLength(20);
    expect(result.hasMore).toBe(true);
    expect(result.audits[0].post.content).toHaveLength(300);
  });

  it('reads the posts before a save inside the organization', async () => {
    const { repo, post } = build();
    await repo.getAuditSnapshot('org1', ['p1'], 'g1');
    expect(post.findMany.mock.calls[0][0].where).toEqual({
      organizationId: 'org1',
      deletedAt: null,
      OR: [{ id: { in: ['p1'] } }, { group: 'g1' }],
    });
  });

  it('reads nothing when there is no id and no group', async () => {
    const { repo, post } = build();
    expect(await repo.getAuditSnapshot('org1', [])).toEqual([]);
    expect(post.findMany).not.toHaveBeenCalled();
  });
});
