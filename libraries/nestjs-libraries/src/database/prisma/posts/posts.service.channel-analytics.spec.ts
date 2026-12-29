import { describe, expect, it, vi } from 'vitest';
import { PostsService } from './posts.service';

// the service pulls Prisma, Redis, storage and the providers in, and loading a
// channel's posts needs none of them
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

const build = () => {
  const getPublished = vi.fn().mockResolvedValue([]);
  const service = new PostsService(
    { getPublishedPostsByIntegration: getPublished } as any,
    { getSocialIntegration: () => ({ postAnalytics: () => [] }) } as any,
    {
      getIntegrationById: vi
        .fn()
        .mockResolvedValue({ id: 'int', providerIdentifier: 'x' }),
    } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any
  );

  return { service, getPublished };
};

describe('getChannelPostsAnalytics pages', () => {
  it.each([
    [undefined, 0],
    [1, 0],
    [0, 0],
    [NaN, 0],
    [2, 10],
    [10, 90],
  ])('page %s skips %s posts', async (page, skip) => {
    const { service, getPublished } = build();

    await service.getChannelPostsAnalytics('org', 'int', 30, page);

    expect(getPublished).toHaveBeenCalledWith(
      'org',
      'int',
      expect.any(Date),
      10,
      skip
    );
  });

  it('returns nothing past page 10', async () => {
    const { service, getPublished } = build();

    expect(
      await service.getChannelPostsAnalytics('org', 'int', 30, 11)
    ).toEqual([]);
    expect(getPublished).not.toHaveBeenCalled();
  });
});
