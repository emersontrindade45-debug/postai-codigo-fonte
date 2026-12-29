import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityFailure, ApplicationFailure } from '@temporalio/common';
import { postWorkflowV115 } from './post.workflow.v1.1.5';

// the workflow runs as a plain function: activities are mocks and sleep only
// records how long it would have waited
const { activities, sleeps } = vi.hoisted(() => ({
  activities: {} as Record<string, any>,
  sleeps: [] as any[],
}));

vi.mock('@temporalio/workflow', async () => {
  const common = await import('@temporalio/common');
  return {
    ActivityFailure: common.ActivityFailure,
    ApplicationFailure: common.ApplicationFailure,
    proxyActivities: () =>
      new Proxy(
        {},
        {
          get:
            (_, name: string) =>
            (...args: any[]) =>
              activities[name](...args),
        }
      ),
    sleep: vi.fn(async (duration: any) => {
      sleeps.push(duration);
    }),
    defineSignal: () => 'poke',
    setHandler: () => {},
    startChild: (...args: any[]) => activities.startChild(...args),
  };
});
vi.mock('@gitroom/orchestrator/activities/post.activity', () => ({
  PostActivity: class {},
}));

const failure = (type?: string) =>
  new ActivityFailure(
    'failed',
    'postSocialPending',
    '1',
    'NON_RETRYABLE_FAILURE' as any,
    'worker',
    ApplicationFailure.create({ type, message: 'boom' })
  );

const channel = {
  id: 'i1',
  name: 'Page',
  providerIdentifier: 'linkedin',
  organizationId: 'org',
  disabled: false,
  refreshNeeded: false,
};

const root = {
  id: 'p1',
  organizationId: 'org',
  state: 'QUEUE',
  settings: '{}',
  integration: channel,
};

const published = [
  { id: 'p1', postId: 'x1', releaseURL: 'https://x/1', status: 'success' },
];

const run = () =>
  postWorkflowV115({
    taskQueue: 'linkedin',
    postId: 'p1',
    organizationId: 'org',
    postNow: true,
  });

const waits = () => sleeps.filter((s) => typeof s === 'string');
const errorStates = () =>
  activities.changeState.mock.calls.filter((c: any[]) => c[1] === 'ERROR');

beforeEach(() => {
  sleeps.length = 0;
  Object.assign(activities, {
    getPost: vi.fn().mockResolvedValue(root),
    getPostsList: vi.fn().mockImplementation(async () => [structuredClone(root)]),
    getIntegrationById: vi.fn().mockResolvedValue(channel),
    isCommentable: vi.fn().mockResolvedValue(true),
    postSocialPending: vi.fn().mockResolvedValue(published),
    postComment: vi.fn().mockResolvedValue(published),
    refreshTokenWithCause: vi.fn().mockResolvedValue({ accessToken: 't' }),
    updatePost: vi.fn(),
    changeState: vi.fn(),
    inAppNotification: vi.fn(),
    sendWebhooks: vi.fn(),
    internalPlugs: vi.fn().mockResolvedValue([]),
    globalPlugs: vi.fn().mockResolvedValue([]),
    checkPostStatus: vi.fn(),
    startChild: vi.fn(),
  });
});

describe('postWorkflowV115 retries', () => {
  it('waits and publishes, never marking the post as failed on the way', async () => {
    activities.postSocialPending
      .mockRejectedValueOnce(failure())
      .mockRejectedValueOnce(failure());

    await run();

    expect(waits()).toEqual(['1 minute', '5 minutes']);
    expect(activities.postSocialPending).toHaveBeenCalledTimes(3);
    expect(activities.updatePost).toHaveBeenCalledWith(
      'p1',
      'x1',
      'https://x/1'
    );
    expect(errorStates()).toHaveLength(0);
  });

  it('gives up after the fourth failure and warns about the account', async () => {
    activities.postSocialPending.mockRejectedValue(failure());

    await run();

    expect(waits()).toEqual(['1 minute', '5 minutes', '15 minutes']);
    expect(activities.postSocialPending).toHaveBeenCalledTimes(4);
    expect(errorStates().at(-1)[2]).toBe(
      'Could not publish after several attempts'
    );
    expect(activities.inAppNotification).toHaveBeenCalledTimes(1);
    expect(activities.updatePost).not.toHaveBeenCalled();
  });

  it.each([
    ['disabled', { ...channel, disabled: true }, 'Channel disabled'],
    ['waiting for reconnection', { ...channel, refreshNeeded: true }, 'Refresh channel needed'],
    ['deleted', { ...channel, deletedAt: '2026-01-01' }, 'Channel disabled'],
    ['gone', null, 'Channel disabled'],
  ])('stops when the channel is %s after a wait', async (_, now, error) => {
    activities.postSocialPending.mockRejectedValue(failure());
    activities.getIntegrationById.mockResolvedValue(now);

    await run();

    expect(activities.postSocialPending).toHaveBeenCalledTimes(1);
    expect(errorStates().map((c: any[]) => c[2])).toEqual([error]);
  });

  it('publishes the details edited and the token renewed during the wait', async () => {
    activities.postSocialPending.mockRejectedValueOnce(failure());
    activities.getPostsList
      .mockResolvedValueOnce([structuredClone(root)])
      .mockResolvedValue([{ ...structuredClone(root), content: 'edited' }]);
    activities.getIntegrationById.mockResolvedValue({
      ...channel,
      token: 'new',
    });

    await run();

    const [integration, [sent]] = activities.postSocialPending.mock.calls[1];
    expect(integration.token).toBe('new');
    expect(sent.content).toBe('edited');
  });

  it.each(['getIntegrationById', 'refreshTokenWithCause'])(
    'does not leave the post queued when %s fails during the retries',
    async (name) => {
      activities.postSocialPending
        .mockRejectedValueOnce(failure())
        .mockRejectedValue(failure('refresh_token'));
      activities[name].mockRejectedValue(new Error('db down'));

      await run();

      expect(errorStates()).toHaveLength(1);
    }
  );

  it('does not publish again when something fails after publishing', async () => {
    activities.updatePost.mockRejectedValue(failure());

    await run();

    expect(activities.postSocialPending).toHaveBeenCalledTimes(1);
    expect(waits()).toEqual([]);
  });

  it('fails a rejected post right away', async () => {
    activities.postSocialPending.mockRejectedValue(failure('bad_body'));

    await run();

    expect(activities.postSocialPending).toHaveBeenCalledTimes(1);
    expect(waits()).toEqual([]);
    expect(errorStates()).toHaveLength(1);
  });

  it('does not spend a wait on a refreshed token', async () => {
    activities.postSocialPending
      .mockRejectedValueOnce(failure('refresh_token'))
      .mockRejectedValue(failure());

    await run();

    expect(waits()).toEqual(['1 minute', '5 minutes', '15 minutes']);
    expect(activities.postSocialPending).toHaveBeenCalledTimes(5);
  });

  it('retries only the comment, without repeating its delay', async () => {
    activities.getPostsList.mockResolvedValue([
      structuredClone(root),
      { ...root, id: 'c1', delay: 2 },
    ]);
    activities.postComment.mockRejectedValueOnce(failure());

    await run();

    expect(activities.postSocialPending).toHaveBeenCalledTimes(1);
    expect(activities.postComment).toHaveBeenCalledTimes(2);
    expect(sleeps).toEqual([120000, '1 minute']);
  });
});

describe('postWorkflowV115 when a comment fails', () => {
  const thread = [
    { ...root, intervalInDays: 1 },
    { ...root, id: 'c1' },
    { ...root, id: 'c2' },
  ];

  beforeEach(() => {
    activities.getPostsList.mockImplementation(async () =>
      structuredClone(thread)
    );
  });

  const expectOnlyTheCommentFailed = () => {
    expect(activities.updatePost.mock.calls.map((c: any[]) => c[0])).toEqual([
      'p1',
    ]);
    expect(errorStates().map((c: any[]) => c[0])).toEqual(['c1']);
    // the post is live: what follows a publication still happens
    expect(activities.sendWebhooks).toHaveBeenCalledTimes(1);
    expect(activities.startChild).toHaveBeenCalledTimes(1);
    const [, title, message] = activities.inAppNotification.mock.calls.at(-1);
    expect(`${title} ${message}`).toContain('https://x/1');
    // it may have gone out without being confirmed
    expect(message).toContain('only the comments that are missing');
  };

  it.each(['bad_body', 'refresh_token'])(
    'keeps the post published after %s',
    async (type) => {
      activities.postComment.mockRejectedValue(failure(type));
      activities.refreshTokenWithCause.mockResolvedValue(false);

      await run();

      expect(activities.postComment).toHaveBeenCalledTimes(1);
      expectOnlyTheCommentFailed();
    }
  );

  it('keeps the post published after the last retry', async () => {
    activities.postComment.mockRejectedValue(failure());

    await run();

    expect(activities.postComment).toHaveBeenCalledTimes(4);
    expectOnlyTheCommentFailed();
  });

  it('keeps the post published when the channel is gone during a wait', async () => {
    activities.postComment.mockRejectedValue(failure());
    activities.getIntegrationById.mockResolvedValue(null);

    await run();

    expectOnlyTheCommentFailed();
  });

  it('keeps the post published when the comment cannot be confirmed', async () => {
    activities.postComment.mockResolvedValue([
      { id: 'c1', postId: '', releaseURL: '', status: 'pending' },
    ]);
    activities.checkPostStatus.mockRejectedValue(failure('bad_body'));

    await run();

    expectOnlyTheCommentFailed();
  });

  it('still fails the post itself when the post is the one rejected', async () => {
    activities.postSocialPending.mockRejectedValue(failure('bad_body'));

    await run();

    expect(errorStates().map((c: any[]) => c[0])).toEqual(['p1']);
    expect(activities.sendWebhooks).not.toHaveBeenCalled();
    expect(activities.startChild).not.toHaveBeenCalled();
  });

  it('fails the post when it went out but could not be recorded', async () => {
    activities.updatePost.mockRejectedValue(failure());

    await run();

    expect(errorStates().map((c: any[]) => c[0])).toEqual(['p1']);
    expect(activities.sendWebhooks).not.toHaveBeenCalled();
  });
});
