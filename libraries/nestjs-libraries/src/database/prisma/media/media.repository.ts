import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { SaveMediaInformationDto } from '@gitroom/nestjs-libraries/dtos/media/save.media.information.dto';

@Injectable()
export class MediaRepository {
  constructor(
    private _media: PrismaRepository<'media'>,
    private _organization: PrismaRepository<'organization'>,
    private _integration: PrismaRepository<'integration'>,
    private _posts: PrismaRepository<'post'>,
    private _clips: PrismaRepository<'clippingClip'>
  ) {}

  async isOrganizationDeleted(org: string) {
    return !!(await this._organization.model.organization.findFirst({
      where: {
        id: org,
        deletedAt: { not: null },
      },
      select: { id: true },
    }));
  }

  // Everything an organization left in storage. Not only the library: channel
  // pictures, generated images attached to posts and clips have no Media row
  async getOrganizationFiles(org: string) {
    const [media, integrations, posts, clips] = await Promise.all([
      this._media.model.media.findMany({
        where: { organizationId: org },
        select: { path: true, thumbnail: true },
      }),
      this._integration.model.integration.findMany({
        where: { organizationId: org, picture: { not: null } },
        select: { picture: true },
      }),
      this._posts.model.post.findMany({
        where: { organizationId: org, image: { not: null } },
        select: { image: true },
      }),
      this._clips.model.clippingClip.findMany({
        where: { clipping: { organizationId: org } },
        select: { path: true, thumbnail: true },
      }),
    ]);

    const attachments = posts.flatMap(({ image }) => {
      try {
        const parsed = JSON.parse(image || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (err) {
        return [];
      }
    });

    return [
      ...new Set<string>(
        [
          ...[...media, ...clips, ...attachments].flatMap((file) => [
            file?.path,
            file?.thumbnail,
          ]),
          ...integrations.map(({ picture }) => picture),
        ].filter((file) => typeof file === 'string' && !!file)
      ),
    ];
  }

  // The ones somebody who is still there points to as well. Compared by file
  // name: it is random, and a crafted address still ends with it
  async getFilesUsedElsewhere(org: string, files: string[]) {
    const others = {
      organizationId: { not: org },
      organization: { deletedAt: null as Date | null },
    };
    const used = new Set<string>();
    const fileName = (file: string) => '/' + file.split('/').pop();

    for (let i = 0; i < files.length; i += 50) {
      const batch = files.slice(i, i + 50);
      const names = batch.map(fileName);
      const sameFile = names.flatMap((name) => [
        { path: { endsWith: name } },
        { thumbnail: { endsWith: name } },
      ]);
      const [media, stillWorn, integrations, posts] = await Promise.all([
        this._media.model.media.findMany({
          where: { ...others, OR: sameFile },
          select: { path: true, thumbnail: true },
        }),
        // a teammate who stays may wear a picture uploaded here
        this._media.model.media.findMany({
          where: {
            organizationId: org,
            OR: sameFile,
            AND: {
              OR: [
                { userPicture: { some: { deletedAt: null } } },
                { agencies: { some: { deletedAt: null } } },
              ],
            },
          },
          select: { path: true, thumbnail: true },
        }),
        this._integration.model.integration.findMany({
          where: {
            ...others,
            OR: names.map((name) => ({ picture: { endsWith: name } })),
          },
          select: { picture: true },
        }),
        this._posts.model.post.findMany({
          where: {
            ...others,
            OR: names.map((name) => ({ image: { contains: name } })),
          },
          select: { image: true },
        }),
      ]);

      const references = [
        ...[...media, ...stillWorn].flatMap((m) => [m.path, m.thumbnail]),
        ...integrations.map((p) => p.picture),
      ].filter(Boolean) as string[];

      batch.forEach((file, index) => {
        const name = names[index];
        if (
          references.some((reference) => reference.endsWith(name)) ||
          posts.some((p) => p.image?.includes(name))
        ) {
          used.add(file);
        }
      });
    }

    return used;
  }

  // Runs once the files are gone, so a retry can still find what is left
  async scrubOrganizationFiles(org: string) {
    await this._media.model.media.updateMany({
      where: { organizationId: org, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await this._media.model.media.updateMany({
      where: { organizationId: org },
      data: { originalName: null, alt: null },
    });
    await this._integration.model.integration.updateMany({
      where: { organizationId: org },
      data: { picture: null },
    });
  }

  saveFile(org: string, fileName: string, filePath: string, originalName?: string) {
    return this._media.model.media.create({
      data: {
        organization: {
          connect: {
            id: org,
          },
        },
        name: fileName,
        path: filePath,
        originalName: originalName || null,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        alt: true,
        status: true,
      },
    });
  }

  // A stored file that never shows in the media library (a thumbnail, a channel
  // picture): the row, deleted from the start, only says whose file it is, so it
  // is removed with the account. Never throws, the file itself is already in use
  async saveHiddenFile(org: string, filePath: string) {
    try {
      await this._media.model.media.create({
        data: {
          organization: { connect: { id: org } },
          name: filePath.split('/').pop()!,
          path: filePath,
          deletedAt: new Date(),
        },
        select: { id: true },
      });
    } catch (err) {
      console.error(`Could not save the owner of ${filePath}:`, err);
    }
  }

  // The files of a deleted organization are removed once, one that is written
  // later has to be removed by whoever wrote it
  async isAccountDeleted(id: string) {
    return !!(await this._media.model.media.findFirst({
      where: { id, organization: { deletedAt: { not: null } } },
      select: { id: true },
    }));
  }

  startProcessing(org: string, id: string) {
    return this._media.model.media.update({
      where: { id, organizationId: org },
      data: { status: 'processing', processingError: null },
      select: { id: true, status: true },
    });
  }

  finishProcessing(
    org: string,
    id: string,
    data: { name?: string; path?: string; fileSize?: number; error?: string }
  ) {
    return this._media.model.media.update({
      where: { id, organizationId: org },
      data: {
        ...(data.name ? { name: data.name } : {}),
        ...(data.path ? { path: data.path } : {}),
        ...(data.fileSize ? { fileSize: data.fileSize } : {}),
        status: data.error ? 'failed' : 'ready',
        processingError: data.error || null,
      },
      select: { id: true, status: true },
    });
  }

  getMediaStatus(org: string, id: string) {
    return this._media.model.media.findFirst({
      where: {
        id,
        organizationId: org,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        alt: true,
        status: true,
        processingError: true,
      },
    });
  }

  getMediaByPath(org: string, path: string) {
    return this._media.model.media.findFirst({
      where: {
        organizationId: org,
        path,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        status: true,
      },
    });
  }

  getMediaById(id: string) {
    return this._media.model.media.findUnique({
      where: {
        id,
      },
    });
  }

  deleteMedia(org: string, id: string) {
    return this._media.model.media.update({
      where: {
        id,
        organizationId: org,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  saveMediaInformation(org: string, data: SaveMediaInformationDto) {
    return this._media.model.media.update({
      where: {
        id: data.id,
        organizationId: org,
      },
      data: {
        alt: data.alt,
        thumbnail: data.thumbnail,
        thumbnailTimestamp: data.thumbnailTimestamp,
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        alt: true,
        thumbnail: true,
        path: true,
        thumbnailTimestamp: true,
      },
    });
  }

  async getMedia(org: string, page: number, search?: string) {
    const pageNum = (page || 1) - 1;
    const trimmedSearch = search?.trim();
    const searchFilter = trimmedSearch
      ? {
          originalName: {
            contains: trimmedSearch,
            mode: 'insensitive' as const,
          },
        }
      : {};
    const query = {
      where: {
        organization: {
          id: org,
        },
        deletedAt: null,
        status: { not: 'processing' },
        ...searchFilter,
      },
    };
    const pages = Math.ceil((await this._media.model.media.count(query)) / 18);
    const results = await this._media.model.media.findMany({
      where: {
        organizationId: org,
        deletedAt: null,
        // still being normalized: it shows up once the workflow releases it
        status: { not: 'processing' },
        ...searchFilter,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        originalName: true,
        path: true,
        thumbnail: true,
        alt: true,
        thumbnailTimestamp: true,
        createdAt: true,
      },
      skip: pageNum * 18,
      take: 18,
    });

    return {
      pages,
      results,
    };
  }
}
