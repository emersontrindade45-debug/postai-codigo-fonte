import { describe, expect, it, vi } from 'vitest';
import { DevToProvider } from './dev.to.provider';
import { GmbProvider } from './gmb.provider';
import { HashnodeProvider } from './hashnode.provider';
import { KickProvider } from './kick.provider';
import { LemmyProvider } from './lemmy.provider';
import { SkoolProvider } from './skool.provider';
import { TwitchProvider } from './twitch.provider';
import { VkProvider } from './vk.provider';
import { WhopProvider } from './whop.provider';

vi.mock('@gitroom/helpers/utils/timer', () => ({
  timer: () => Promise.resolve(),
}));

// Seventh argument of SocialAbstract.fetch: repeatOnRateLimit
const REPEAT_ON_RATE_LIMIT = 6;

const json = (body: unknown) => new Response(JSON.stringify(body));

// Runs the publish with this.fetch replaced and returns the arguments of the
// call that creates the post.
const createCall = async (
  provider: any,
  publish: () => Promise<unknown>,
  match: RegExp,
  answer: unknown
) => {
  const fetchSpy = vi
    .spyOn(provider, 'fetch')
    .mockImplementation(async () => json(answer));
  await publish();
  const call = fetchSpy.mock.calls.find(([url]) => match.test(String(url)));
  expect(call, `no call to ${match}`).toBeDefined();
  return call!;
};

const post = (settings: any = {}, message = 'hello') => ({
  id: 'p1',
  message,
  settings,
  media: [],
});

describe('providers declare the create call as repeatable on a 429', () => {
  it('Dev.to', async () => {
    const provider = new DevToProvider();
    const call = await createCall(
      provider,
      () => provider.post('1', 'token', [post({ title: 't' })] as any, {} as any),
      /articles/,
      { id: 1, url: 'https://dev.to/a' }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('Hashnode', async () => {
    const provider = new HashnodeProvider();
    const call = await createCall(
      provider,
      () =>
        provider.post(
          '1',
          'token',
          [post({ title: 't', publication: 'x', tags: [] })] as any,
          {} as any
        ),
      /hashnode/,
      { data: { publishPost: { post: { id: '1', url: 'u' } } } }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('Google Business', async () => {
    const provider = new GmbProvider();
    const call = await createCall(
      provider,
      () => provider.post('locations/1', 'token', [post()] as any),
      /localPosts/,
      { name: 'locations/1/localPosts/2' }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('Kick', async () => {
    const provider = new KickProvider();
    const call = await createCall(
      provider,
      () =>
        provider.post('1', 'token', [post()] as any, { profile: 'x' } as any),
      /kick\.com\/public\/v1\/chat/,
      { data: { message_id: 'm', is_sent: true } }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('Twitch chat message', async () => {
    const provider = new TwitchProvider();
    const call = await createCall(
      provider,
      () =>
        provider.post('1', 'token', [post()] as any, { profile: 'x' } as any),
      /chat\/messages/,
      { data: [{ message_id: 'm', is_sent: true }] }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('Whop', async () => {
    const provider = new WhopProvider();
    const call = await createCall(
      provider,
      () =>
        provider.post(
          '1',
          'token',
          [post({ experience: 'e' })] as any,
          {} as any
        ),
      /forum_posts/,
      { id: 'f1' }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('Skool', async () => {
    const provider = new SkoolProvider();
    vi.spyOn(provider as any, 'getCookies').mockReturnValue({
      client_id: 'c',
      auth_token: 'a',
    });
    const call = await createCall(
      provider,
      () =>
        provider.post(
          '1',
          'token',
          [post({ group: 'g', title: 't' })] as any,
          {} as any
        ),
      /posts\?follow=true/,
      { id: 'p', name: 'n' }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  it('VK', async () => {
    const provider = new VkProvider();
    vi.spyOn(provider as any, 'uploadMedia').mockResolvedValue([]);
    const call = await createCall(
      provider,
      () => provider.post('1', 'token', [post()] as any),
      /wall\.post/,
      { response: { post_id: 1 } }
    );
    expect(call[REPEAT_ON_RATE_LIMIT]).toBe(true);
  });

  describe('Lemmy', () => {
    const run = async (communities: number) => {
      const provider = new LemmyProvider();
      vi.spyOn(provider as any, 'getJwtAndService').mockResolvedValue({
        jwt: 'j',
        service: 'https://lemmy.example',
      });
      const subreddit = Array.from({ length: communities }, (_, i) => ({
        value: { id: String(i + 1), title: 't' },
      }));
      return createCall(
        provider,
        () =>
          provider.post('1', 'token', [post({ subreddit })] as any, {} as any),
        /api\/v3\/post/,
        { post_view: { post: { id: 1 } } }
      );
    };

    it('repeats when it posts to one community', async () => {
      expect((await run(1))[REPEAT_ON_RATE_LIMIT]).toBe(true);
    });

    it('does not repeat when it posts to several communities: the earlier ones would be posted twice', async () => {
      expect((await run(2))[REPEAT_ON_RATE_LIMIT]).toBe(false);
    });
  });
});
