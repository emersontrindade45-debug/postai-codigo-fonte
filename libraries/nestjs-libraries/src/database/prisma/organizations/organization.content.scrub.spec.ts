import { describe, expect, it, vi } from 'vitest';
import { OrganizationRepository } from './organization.repository';

// every table answers any call and remembers it
const database = (rows: Record<string, any[]> = {}) => {
  const calls: { table: string; method: string; args: any }[] = [];
  const tables: Record<string, any> = {};
  const model = new Proxy(
    {},
    {
      get: (_, table: string) =>
        (tables[table] ||= new Proxy(
          {},
          {
            get: (__, method: string) =>
              vi.fn(async (args: any) => {
                calls.push({ table, method, args });
                if (method === 'findMany') return rows[table] || [];
                if (method === 'findFirst') {
                  return rows[table] ? rows[table][0] || null : { id: 'org' };
                }
                if (method === 'count') return (rows[table] || []).length;
                return {};
              }),
          }
        )),
    }
  );
  const prisma = { model } as any;
  return {
    calls,
    repo: new OrganizationRepository(prisma, prisma, prisma, prisma, prisma),
    writes: (table: string) =>
      calls
        .filter((c) => c.table === table && c.method.startsWith('update'))
        .map((c) => c.args),
  };
};

describe('OrganizationRepository.scrubOrganizationContent', () => {
  it('erases the text of posts, keeping the rows', async () => {
    const { repo, writes, calls } = database();

    await repo.scrubOrganizationContent('org');

    expect(writes('post')).toEqual([
      {
        where: { organizationId: 'org' },
        data: {
          content: '',
          title: null,
          description: null,
          settings: null,
          image: null,
          note: null,
          error: null,
          releaseId: null,
          releaseURL: null,
        },
      },
    ]);
    expect(calls.filter((c) => c.method.startsWith('delete'))).toEqual([]);
  });

  it('never writes outside of the organization', async () => {
    const { repo, calls } = database({
      customer: [{ id: 'c1' }],
      automationRun: [{ id: 'r1' }],
      thirdParty: [{ id: 't1' }],
      mastra_threads: [{ id: 'th1' }],
    });

    await repo.scrubOrganizationContent('org');

    for (const { args, method } of calls) {
      if (method === 'findMany' || method.startsWith('update')) {
        expect(JSON.stringify(args.where)).toMatch(/"(org|c1|r1|t1|th1)"/);
      }
    }
  });

  it('gives each customer and commenter a different placeholder', async () => {
    const { repo, writes } = database({
      customer: [{ id: 'c1' }, { id: 'c2' }],
      automationRun: [{ id: 'r1' }, { id: 'r2' }],
    });

    await repo.scrubOrganizationContent('org');

    expect(writes('customer').map((w) => w.data.name)).toEqual(['c1', 'c2']);
    expect(writes('automationRun').map((w) => w.data.senderId)).toEqual([
      'r1',
      'r2',
    ]);
  });

  it('erases the assistant conversations, also messages of its threads', async () => {
    const { repo, writes } = database({ mastra_threads: [{ id: 'th1' }] });

    await repo.scrubOrganizationContent('org');

    expect(writes('mastra_messages')[0].where.OR).toEqual([
      { resourceId: 'org' },
      { thread_id: { in: ['th1'] } },
    ]);
  });

  it.each([undefined, ''])('refuses the id %j', async (id) => {
    const { repo, calls } = database();

    await expect(repo.scrubOrganizationContent(id as any)).rejects.toThrow();

    expect(calls).toEqual([]);
  });

  it('refuses an organization that is not deleted', async () => {
    const { repo, calls } = database({ organization: [] });

    await expect(repo.scrubOrganizationContent('org')).rejects.toThrow();

    expect(calls.map((c) => c.method)).toEqual(['findFirst']);
  });

  it('keeps plug settings readable as a list', async () => {
    const { repo, writes } = database();

    await repo.scrubOrganizationContent('org');

    expect(writes('plugs')[0].data).toEqual({ data: '[]' });
  });

  it('leaves OAuth apps alone, other organizations sign in through them', async () => {
    const { repo, calls } = database();

    await repo.scrubOrganizationContent('org');

    expect(calls.filter((c) => /^oAuth/.test(c.table))).toEqual([]);
  });
});
