import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BadBody, SocialAbstract } from './social.abstract';

// the waits between retries are real timers in production
vi.mock('@gitroom/helpers/utils/timer', () => ({
  timer: () => Promise.resolve(),
}));
vi.mock('@gitroom/nestjs-libraries/temporal/temporal.heartbeat', () => ({
  setHeartbeatDetails: () => undefined,
}));

class TestProvider extends SocialAbstract {
  identifier = 'test';
}

const answer = (status: number, body = '{}') =>
  Promise.resolve(new Response(body, { status }));

describe('SocialAbstract rate limit', () => {
  const provider = new TestProvider();
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('fetch', () => {
    it('fails for good with BadBody once the 429 retries run out', async () => {
      fetchMock.mockImplementation(() => answer(429, 'slow down'));

      await expect(
        provider.fetch('https://example.com/a', {}, 'test')
      ).rejects.toBeInstanceOf(BadBody);
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it('throws a plain error on an exhausted 429 when repeatOnRateLimit is set', async () => {
      fetchMock.mockImplementation(() => answer(429, 'slow down'));

      const error = await provider
        .fetch('https://example.com/a', {}, 'test', 0, false, '', true)
        .catch((err) => err);

      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(BadBody);
      expect(error.message).toContain('slow down');
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it('still succeeds when the 429 clears during the retries', async () => {
      fetchMock
        .mockImplementationOnce(() => answer(429))
        .mockImplementationOnce(() => answer(200, '{"ok":true}'));

      const response = await provider.fetch(
        'https://example.com/a',
        {},
        'test',
        0,
        false,
        '',
        true
      );

      expect(response.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('keeps an exhausted 500 as BadBody even with repeatOnRateLimit', async () => {
      fetchMock.mockImplementation(() => answer(500, 'boom'));

      await expect(
        provider.fetch('https://example.com/a', {}, 'test', 0, false, '', true)
      ).rejects.toBeInstanceOf(BadBody);
    });

    it('keeps a 400 as BadBody without retrying, even with repeatOnRateLimit', async () => {
      fetchMock.mockImplementation(() => answer(400, 'bad'));

      await expect(
        provider.fetch('https://example.com/a', {}, 'test', 0, false, '', true)
      ).rejects.toBeInstanceOf(BadBody);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('runStreamedUpload', () => {
    const rateLimited = () => {
      throw { response: { status: 429, data: { message: 'slow down' } } };
    };

    it('fails for good with BadBody once the 429 retries run out', async () => {
      const func = vi.fn(rateLimited);

      await expect(
        (provider as any).runStreamedUpload(func, 'test')
      ).rejects.toBeInstanceOf(BadBody);
      expect(func).toHaveBeenCalledTimes(4);
    });

    it('throws a plain error on an exhausted 429 when repeatOnRateLimit is set', async () => {
      const func = vi.fn(rateLimited);

      const error = await (provider as any)
        .runStreamedUpload(func, 'test', 0, true)
        .catch((err: any) => err);

      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(BadBody);
      expect(error.message).toContain('slow down');
      expect(func).toHaveBeenCalledTimes(4);
    });

    it('keeps an exhausted 500 as BadBody even with repeatOnRateLimit', async () => {
      const func = vi.fn(() => {
        throw { response: { status: 500, data: 'boom' } };
      });

      await expect(
        (provider as any).runStreamedUpload(func, 'test', 0, true)
      ).rejects.toBeInstanceOf(BadBody);
    });
  });
});
