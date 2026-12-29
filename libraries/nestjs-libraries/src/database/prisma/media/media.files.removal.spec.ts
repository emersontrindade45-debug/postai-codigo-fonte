import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaService } from './media.service';
import { MediaRepository } from './media.repository';

const stored = (name: string) => `https://files.test/${name}`;

const model = (rows: Record<string, any> = {}) => ({
  model: {
    organization: { findFirst: vi.fn().mockResolvedValue(rows.organization) },
    media: {
      findMany: vi.fn().mockResolvedValue(rows.media || []),
      updateMany: vi.fn(),
    },
    integration: {
      findMany: vi.fn().mockResolvedValue(rows.integration || []),
      updateMany: vi.fn(),
    },
    post: { findMany: vi.fn().mockResolvedValue(rows.post || []) },
    clippingClip: { findMany: vi.fn().mockResolvedValue(rows.clip || []) },
  },
});

const repository = (rows: Record<string, any>) => {
  const prisma = model(rows) as any;
  return {
    prisma,
    repo: new MediaRepository(prisma, prisma, prisma, prisma, prisma),
  };
};

describe('MediaRepository.getOrganizationFiles', () => {
  it('collects media, channel pictures, post attachments and clips once each', async () => {
    const { repo } = repository({
      media: [{ path: stored('a.png'), thumbnail: stored('a-thumb.jpg') }],
      integration: [{ picture: stored('channel.jpg') }],
      post: [
        {
          image: JSON.stringify([
            { id: '1', path: stored('a.png') },
            { id: '2', path: stored('ai.png'), thumbnail: stored('ai.jpg') },
          ]),
        },
        { image: 'not json' },
        { image: null },
      ],
      clip: [{ path: stored('clip-1.mp4'), thumbnail: null }],
    });

    expect((await repo.getOrganizationFiles('org')).sort()).toEqual(
      [
        'a-thumb.jpg',
        'a.png',
        'ai.jpg',
        'ai.png',
        'channel.jpg',
        'clip-1.mp4',
      ].map(stored)
    );
  });
});

describe('MediaRepository.getFilesUsedElsewhere', () => {
  it('matches by file name, so a crafted address cannot hide the owner', async () => {
    const { repo, prisma } = repository({});
    prisma.model.media.findMany.mockImplementation(async ({ where }: any) =>
      where.organizationId === 'org'
        ? []
        : [{ path: stored('victim.png'), thumbnail: null }]
    );

    const used = await repo.getFilesUsedElsewhere('org', [
      stored('x/victim.png'),
      stored('own.png'),
    ]);

    expect([...used]).toEqual([stored('x/victim.png')]);
  });

  it('keeps the profile picture or agency logo of who stays', async () => {
    const { repo, prisma } = repository({});
    prisma.model.media.findMany.mockImplementation(async ({ where }: any) =>
      where.organizationId === 'org'
        ? [{ path: stored('avatar.png'), thumbnail: null }]
        : []
    );

    const used = await repo.getFilesUsedElsewhere('org', [
      stored('avatar.png'),
      stored('own.png'),
    ]);

    expect([...used]).toEqual([stored('avatar.png')]);
    const own = prisma.model.media.findMany.mock.calls
      .map(([args]: any) => args.where)
      .find((where: any) => where.organizationId === 'org');
    expect(own.AND.OR).toEqual([
      { userPicture: { some: { deletedAt: null } } },
      { agencies: { some: { deletedAt: null } } },
    ]);
  });
});

describe('MediaService.removeOrganizationFiles', () => {
  let repo: any;
  let storage: any;
  let organizations: any;
  let service: MediaService;

  beforeEach(() => {
    repo = {
      isOrganizationDeleted: vi.fn().mockResolvedValue(true),
      getOrganizationFiles: vi
        .fn()
        .mockResolvedValue([stored('a.png'), stored('b.png')]),
      getFilesUsedElsewhere: vi.fn().mockResolvedValue(new Set()),
      scrubOrganizationFiles: vi.fn(),
    };
    organizations = {
      scrubOrganizationContent: vi.fn(),
      countOrganizationContent: vi.fn().mockResolvedValue({ posts: 3 }),
    };
    storage = {
      isStoredUrl: (url: string) => url.startsWith('https://files.test/'),
      removeFile: vi.fn().mockResolvedValue(undefined),
    };
    service = new MediaService(
      repo,
      {} as any,
      {} as any,
      {} as any,
      {
        client: { getRawClient: () => null },
      } as any,
      organizations
    );
    (service as any).storage = storage;
  });

  it('removes every stored file and then scrubs the records', async () => {
    await service.removeOrganizationFiles('org');

    expect(storage.removeFile.mock.calls).toEqual([
      [stored('a.png')],
      [stored('b.png')],
    ]);
    expect(repo.scrubOrganizationFiles).toHaveBeenCalledWith('org');
    expect(organizations.scrubOrganizationContent).toHaveBeenCalledWith('org');
  });

  it('previews what would be removed without removing anything', async () => {
    await expect(service.previewOrganizationRemoval('org')).resolves.toEqual({
      files: 2,
      posts: 3,
    });

    expect(storage.removeFile).not.toHaveBeenCalled();
    expect(repo.scrubOrganizationFiles).not.toHaveBeenCalled();
    expect(organizations.scrubOrganizationContent).not.toHaveBeenCalled();
  });

  it('never touches the files of an organization that is not deleted', async () => {
    repo.isOrganizationDeleted.mockResolvedValue(false);

    await service.removeOrganizationFiles('org');

    expect(storage.removeFile).not.toHaveBeenCalled();
    expect(repo.scrubOrganizationFiles).not.toHaveBeenCalled();
    expect(organizations.scrubOrganizationContent).not.toHaveBeenCalled();
  });

  it('refuses an empty id before looking anything up', async () => {
    await expect(
      service.removeOrganizationFiles(undefined as any)
    ).rejects.toThrow();

    expect(repo.isOrganizationDeleted).not.toHaveBeenCalled();
    expect(storage.removeFile).not.toHaveBeenCalled();
  });

  it('keeps external addresses and files another organization uses', async () => {
    repo.getOrganizationFiles.mockResolvedValue([
      'https://other.test/avatar.png',
      stored('shared.png'),
      stored('own.png'),
    ]);
    repo.getFilesUsedElsewhere.mockResolvedValue(
      new Set([stored('shared.png')])
    );

    await service.removeOrganizationFiles('org');

    expect(storage.removeFile.mock.calls).toEqual([[stored('own.png')]]);
  });

  it('counts a file that is already gone as removed', async () => {
    storage.removeFile.mockRejectedValue(
      Object.assign(new Error('missing'), { code: 'ENOENT' })
    );

    await service.removeOrganizationFiles('org');

    expect(repo.scrubOrganizationFiles).toHaveBeenCalledWith('org');
  });

  it('tries every file, then fails without scrubbing so it can be retried', async () => {
    storage.removeFile
      .mockRejectedValueOnce(new Error('storage down'))
      .mockResolvedValue(undefined);

    await expect(service.removeOrganizationFiles('org')).rejects.toThrow(
      '1 of 2'
    );

    expect(storage.removeFile).toHaveBeenCalledTimes(2);
    expect(repo.scrubOrganizationFiles).not.toHaveBeenCalled();
    expect(organizations.scrubOrganizationContent).not.toHaveBeenCalled();
  });

  it('skips a path that climbs out of the folder instead of getting stuck', async () => {
    repo.getOrganizationFiles.mockResolvedValue([
      stored('../secret'),
      stored('own.png'),
    ]);

    await service.removeOrganizationFiles('org');

    expect(storage.removeFile.mock.calls).toEqual([[stored('own.png')]]);
    expect(repo.scrubOrganizationFiles).toHaveBeenCalledWith('org');
  });
});
