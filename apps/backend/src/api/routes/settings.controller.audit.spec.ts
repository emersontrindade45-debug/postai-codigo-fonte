import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { SettingsController } from './settings.controller';
import { CHECK_POLICIES_KEY } from '@gitroom/backend/services/auth/permissions/permissions.ability';
import {
  AuthorizationActions,
  Sections,
} from '@gitroom/backend/services/auth/permissions/permission.exception.class';

vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service',
  () => ({ OrganizationService: class {} })
);
vi.mock(
  '@gitroom/nestjs-libraries/database/prisma/posts/posts.service',
  () => ({ PostsService: class {} })
);

describe('SettingsController audit log', () => {
  it('is for admins and owners only', () => {
    expect(
      Reflect.getMetadata(
        CHECK_POLICIES_KEY,
        SettingsController.prototype.getAudit
      )
    ).toEqual([[AuthorizationActions.Create, Sections.ADMIN]]);
  });

  it('lists the log of the current organization', async () => {
    const getAudits = vi.fn().mockResolvedValue({ audits: [] });
    const controller = new SettingsController({} as any, { getAudits } as any);

    await controller.getAudit({ id: 'org1' } as any, { page: 2 });
    await controller.getAudit({ id: 'org1' } as any, {});

    expect(getAudits.mock.calls).toEqual([
      ['org1', 2],
      ['org1', 0],
    ]);
  });
});
