import { describe, expect, it, vi } from 'vitest';
import { WebhooksRepository } from './webhooks.repository';

describe('WebhooksRepository organization scope', () => {
  it('links a webhook only to channels of the same organization', async () => {
    const webhooks = {
      upsert: vi.fn().mockResolvedValue({ id: 'hook' }),
      update: vi.fn().mockResolvedValue({}),
    };
    const repository = new WebhooksRepository({ model: { webhooks } } as any);

    await repository.createWebhook('org', {
      url: 'https://example.com',
      name: 'hook',
      integrations: [{ id: 'channel' }],
    } as any);

    expect(webhooks.update.mock.calls[0][0].data.integrations.create).toEqual([
      { integration: { connect: { id: 'channel', organizationId: 'org' } } },
    ]);
  });
});
