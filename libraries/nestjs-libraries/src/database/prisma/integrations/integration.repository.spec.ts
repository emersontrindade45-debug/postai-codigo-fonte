import { describe, expect, it, vi } from 'vitest';
import { IntegrationRepository } from './integration.repository';

const build = () => {
  const integration = { update: vi.fn().mockResolvedValue({ id: 'channel' }) };
  const plugs = { upsert: vi.fn().mockResolvedValue({ activated: true }) };
  const repository = new IntegrationRepository(
    { model: { integration } } as any,
    {} as any,
    { model: { plugs } } as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any
  );
  return { repository, integration, plugs };
};

describe('IntegrationRepository organization scope', () => {
  it('connects a channel only to a customer of the same organization', async () => {
    const { repository, integration } = build();

    await repository.updateIntegrationGroup('org', 'channel', 'customer');

    expect(integration.update.mock.calls[0][0].data).toEqual({
      customer: { connect: { id: 'customer', orgId: 'org' } },
    });
  });

  it('creates a plug only on a channel of the same organization', async () => {
    const { repository, plugs } = build();

    await repository.createOrUpdatePlug('org', 'channel', {
      func: 'plug',
      fields: [],
    } as any);

    expect(plugs.upsert.mock.calls[0][0].create).toMatchObject({
      integration: { connect: { id: 'channel', organizationId: 'org' } },
      organization: { connect: { id: 'org' } },
    });
  });
});
