import { describe, expect, it, vi } from 'vitest';
import { ClippingService } from './clipping.service';

describe('ClippingService.removeOrganizationClippingFiles', () => {
  it('removes the working files that no record points to', async () => {
    const clippings = {
      getDeletedOrganizationClippings: vi
        .fn()
        .mockResolvedValue([{ id: 'c1', clips: [{ id: 'k1' }] }]),
    };
    const service = new ClippingService(
      clippings as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any
    );
    const removeFile = vi.fn().mockResolvedValue(undefined);
    (service as any).storage = { removeFile };

    await service.removeOrganizationClippingFiles('org');

    expect(clippings.getDeletedOrganizationClippings).toHaveBeenCalledWith(
      'org'
    );
    expect(removeFile.mock.calls.map(([key]) => key)).toEqual([
      'clipping-c1-transcript.json',
      'clipping-c1-audio.ogg',
      'clip-k1-source.mp4',
      'clip-k1-words.json',
      'clip-k1.mp4',
      'clip-k1.jpg',
    ]);
  });
});
