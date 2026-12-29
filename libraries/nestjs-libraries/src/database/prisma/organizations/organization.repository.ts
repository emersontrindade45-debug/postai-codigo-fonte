import { AssignableRole } from '@gitroom/helpers/auth/role.capabilities';
import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import {
  Prisma,
  Role,
  ShortLinkPreference,
  SubscriptionTier,
} from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { CreateOrgUserDto } from '@gitroom/nestjs-libraries/dtos/auth/create.org.user.dto';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { makeSecureId } from '@gitroom/nestjs-libraries/services/make.secure.id';

@Injectable()
export class OrganizationRepository {
  constructor(
    private _organization: PrismaRepository<'organization'>,
    private _userOrg: PrismaRepository<'userOrganization'>,
    private _user: PrismaRepository<'user'>,
    private _oauthAuth: PrismaRepository<'oAuthAuthorization'>,
    private _content: PrismaRepository<
      | 'post'
      | 'comments'
      | 'postApproval'
      | 'postAudit'
      | 'errors'
      | 'signatures'
      | 'sets'
      | 'tags'
      | 'webhooks'
      | 'plugs'
      | 'automation'
      | 'automationRun'
      | 'autoPost'
      | 'notifications'
      | 'clipping'
      | 'clippingClip'
      | 'thirdParty'
      | 'integration'
      | 'gitHub'
      | 'customer'
      | 'mastra_threads'
      | 'mastra_messages'
      | 'mastra_resources'
    >
  ) {}

  createMaxUser(id: string, name: string, saasName: string, email: string) {
    return this._organization.model.organization.create({
      select: {
        id: true,
        apiKey: true,
      },
      data: {
        name: name ? `${name}###${id}` : `Unnamed User###${id}`,
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
        isTrailing: false,
        subscription: {
          create: {
            totalChannels: 1000000,
            subscriptionTier: 'ULTIMATE',
            isLifetime: true,
            period: 'YEARLY',
          },
        },
        users: {
          create: {
            role: Role.SUPERADMIN,
            user: {
              create: {
                activated: true,
                email: email
                  ? email.split('@').join(`+${saasName}@`)
                  : `${saasName}+` +
                    makeId(10) +
                    `@${process.env.EMAIL_FALLBACK_DOMAIN || 'example.com'}`,
                name: name ? `${name}###${id}` : `Unnamed User###${id}`,
                providerName: 'LOCAL',
                password: AuthService.hashPassword(makeSecureId(500)),
                timezone: 0,
              },
            },
          },
        },
      },
    });
  }

  getOrgByApiKey(api: string) {
    return this._organization.model.organization.findFirst({
      where: {
        apiKey: api,
        deletedAt: null,
      },
      include: {
        subscription: {
          select: {
            subscriptionTier: true,
            totalChannels: true,
            isLifetime: true,
          },
        },
      },
    });
  }

  getCount() {
    return this._organization.model.organization.count();
  }

  // The org's owner (an invite only ever grants USER or ADMIN), so inviting a
  // super admin into an org can't turn its API key into the super-admin API
  getSuperAdminUser(orgId: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        organizationId: orgId,
        disabled: false,
        role: Role.SUPERADMIN,
        user: {
          isSuperAdmin: true,
          deletedAt: null,
        },
      },
    });
  }

  getPrivilegedNonSuperAdminUser(orgId: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        organizationId: orgId,
        disabled: false,
        role: {
          in: [Role.SUPERADMIN, Role.ADMIN],
        },
        user: {
          isSuperAdmin: false,
          deletedAt: null,
        },
      },
    });
  }

  getUserOrg(id: string) {
    return this._userOrg.model.userOrganization.findFirst({
      where: {
        id,
      },
      select: {
        user: true,
        organization: {
          include: {
            users: {
              select: {
                id: true,
                disabled: true,
                role: true,
                userId: true,
              },
            },
            subscription: {
              select: {
                subscriptionTier: true,
                totalChannels: true,
                isLifetime: true,
              },
            },
          },
        },
      },
    });
  }

  getImpersonateUser(name: string) {
    return this._userOrg.model.userOrganization.findMany({
      where: {
        OR: [
          {
            organizationId: {
              contains: name,
            },
          },
          {
            organization: {
              OR: [
                {
                  paymentId: {
                    equals: name,
                  },
                },
                {
                  subscription: {
                    identifier: {
                      equals: name,
                    },
                  },
                },
                {
                  Integration: {
                    some: {
                      id: name,
                    },
                  },
                },
                {
                  post: {
                    some: {
                      id: name,
                    },
                  },
                },
              ],
            },
          },
          {
            user: {
              OR: [
                {
                  name: {
                    contains: name,
                    mode: 'insensitive',
                  },
                },
                {
                  email: {
                    contains: name,
                    mode: 'insensitive',
                  },
                },
                {
                  id: {
                    contains: name,
                  },
                },
              ],
            },
          },
        ],
      },
      select: {
        id: true,
        role: true,
        disabled: true,
        organization: {
          select: {
            id: true,
            name: true,
            paymentId: true,
            deletedAt: true,
            subscription: {
              select: {
                subscriptionTier: true,
                identifier: true,
                isLifetime: true,
                period: true,
                cancelAt: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            activated: true,
            providerName: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  updateApiKey(orgId: string) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
      },
      select: {
        id: true,
      },
    });
  }

  async getOrgsByUserId(userId: string) {
    return this._organization.model.organization.findMany({
      where: {
        deletedAt: null,
        users: {
          some: {
            userId,
          },
        },
      },
      include: {
        users: {
          where: {
            userId,
          },
          select: {
            disabled: true,
            role: true,
          },
        },
        subscription: {
          select: {
            subscriptionTier: true,
            totalChannels: true,
            isLifetime: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async getOrgById(id: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id,
      },
    });
  }

  getOrgByIdWithSubscription(id: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id,
      },
      include: {
        subscription: {
          select: {
            subscriptionTier: true,
            totalChannels: true,
            isLifetime: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async getAccountOverview(orgId: string) {
    const [organization, members] = await Promise.all([
      this._organization.model.organization.findUnique({
        where: {
          id: orgId,
        },
        select: {
          id: true,
          name: true,
          createdAt: true,
          deletedAt: true,
          allowTrial: true,
          isTrailing: true,
          subscription: {
            select: {
              subscriptionTier: true,
              period: true,
              identifier: true,
              totalChannels: true,
              isLifetime: true,
              cancelAt: true,
              createdAt: true,
              updatedAt: true,
              deletedAt: true,
            },
          },
        },
      }),
      this._userOrg.model.userOrganization.findMany({
        where: {
          organizationId: orgId,
        },
        orderBy: {
          createdAt: 'asc',
        },
        select: {
          role: true,
          disabled: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              email: true,
              activated: true,
              providerName: true,
              lastOnline: true,
              createdAt: true,
            },
          },
        },
      }),
    ]);

    if (!organization) {
      return null;
    }

    const owner = members.find((member) => member.role === Role.SUPERADMIN);
    const lastOnlineMax = members.reduce<Date | null>(
      (latest, member) =>
        !latest || member.user.lastOnline > latest
          ? member.user.lastOnline
          : latest,
      null
    );

    return {
      organization: {
        id: organization.id,
        name: organization.name,
        createdAt: organization.createdAt,
        deletedAt: organization.deletedAt,
        allowTrial: organization.allowTrial,
        isTrailing: organization.isTrailing,
      },
      subscription: organization.subscription || null,
      owner: owner
        ? {
            ...owner.user,
            role: owner.role,
            memberSince: owner.createdAt,
          }
        : null,
      users: {
        total: members.length,
        activated: members.filter((member) => member.user.activated).length,
        disabled: members.filter((member) => member.disabled).length,
        lastOnlineMax,
      },
    };
  }

  getUsersByEmail(email: string) {
    return this._user.model.user.findMany({
      where: {
        email,
      },
    });
  }

  async addUserToOrg(
    userId: string,
    id: string,
    orgId: string,
    role: AssignableRole
  ) {
    const checkIfInviteExists = await this._user.model.user.findFirst({
      where: {
        inviteId: id,
      },
    });

    if (checkIfInviteExists) {
      return false;
    }

    const checkIfMemberExists =
      await this._userOrg.model.userOrganization.findFirst({
        where: {
          userId,
          organizationId: orgId,
        },
      });

    if (checkIfMemberExists) {
      return false;
    }

    const checkForSubscription =
      await this._organization.model.organization.findFirst({
        where: {
          id: orgId,
        },
        select: {
          subscription: true,
        },
      });

    if (
      process.env.STRIPE_PUBLISHABLE_KEY &&
      checkForSubscription?.subscription?.subscriptionTier ===
        SubscriptionTier.STANDARD
    ) {
      return false;
    }

    await this.revokeOAuthAuthorizations(orgId, userId);

    const create = await this._userOrg.model.userOrganization.create({
      data: {
        role,
        userId,
        organizationId: orgId,
      },
    });

    await this._user.model.user.update({
      where: {
        id: userId,
      },
      data: {
        inviteId: id,
      },
    });

    return create;
  }

  async createOrgAndUser(
    body: Omit<CreateOrgUserDto, 'providerToken'> & { providerId?: string },
    hasEmail: boolean,
    ip: string,
    userAgent: string
  ) {
    return this._organization.model.organization.create({
      data: {
        name: body.company,
        apiKey: AuthService.fixedEncryption(makeSecureId(20)),
        allowTrial: true,
        isTrailing: true,
        users: {
          create: {
            role: Role.SUPERADMIN,
            user: {
              create: {
                activated: body.provider !== 'LOCAL' || !hasEmail,
                email: body.email,
                password: body.password
                  ? AuthService.hashPassword(body.password)
                  : '',
                providerName: body.provider,
                providerId: body.providerId || '',
                timezone: 0,
                ip,
                agent: userAgent,
              },
            },
          },
        },
      },
      select: {
        id: true,
        users: {
          select: {
            user: true,
          },
        },
      },
    });
  }

  getOrgByCustomerId(customerId: string) {
    return this._organization.model.organization.findFirst({
      where: {
        paymentId: customerId,
      },
    });
  }

  async setStreak(organizationId: string, type: 'start' | 'end') {
    try {
      await this._organization.model.organization.update({
        where: {
          id: organizationId,
          ...(type === 'start'
            ? {
                streakSince: null,
              }
            : {}),
        },
        data: {
          ...(type === 'end' ? { streakSince: null } : {}),
          ...(type === 'start' ? { streakSince: new Date() } : {}),
        },
      });
    } catch (err) {}
  }

  async getLastPublishDate(organizationId: string) {
    // Still publishing, or about to: a post scheduled exactly a day after the
    // previous one must not end the streak
    const lookahead = Date.now() + 5 * 60 * 1000;
    const [org, recurring] = await Promise.all([
      this._organization.model.organization.findUnique({
        where: {
          id: organizationId,
        },
        select: {
          post: {
            where: {
              deletedAt: null,
              parentPostId: null,
              intervalInDays: null,
              OR: [
                { state: 'PUBLISHED' },
                { state: 'QUEUE', publishDate: { lte: new Date(lookahead) } },
              ],
            },
            orderBy: {
              publishDate: 'desc',
            },
            take: 1,
            select: {
              publishDate: true,
            },
          },
        },
      }),
      // Recurring posts keep their first publishDate and are republished on
      // the interval grid, count their latest occurrence instead
      this._organization.model.organization.findUnique({
        where: {
          id: organizationId,
        },
        select: {
          post: {
            where: {
              deletedAt: null,
              parentPostId: null,
              intervalInDays: { not: null },
              state: { in: ['PUBLISHED', 'QUEUE'] },
              publishDate: { lte: new Date(lookahead) },
            },
            select: {
              publishDate: true,
              intervalInDays: true,
            },
          },
        },
      }),
    ]);

    const dates = [
      ...(org?.post || []).map((p) => p.publishDate.getTime()),
      ...(recurring?.post || []).map((p) => {
        const first = p.publishDate.getTime();
        const interval = p.intervalInDays * 24 * 60 * 60 * 1000;
        return first + Math.floor((lookahead - first) / interval) * interval;
      }),
    ];

    // Never in the future, the streak workflow sleeps until a day after it
    return dates.length ? Math.min(Math.max(...dates), Date.now()) : null;
  }

  async getTeam(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        users: {
          select: {
            role: true,
            user: {
              select: {
                email: true,
                id: true,
                sendSuccessEmails: true,
                sendFailureEmails: true,
                sendStreakEmails: true,
              },
            },
          },
        },
      },
    });
  }

  getAllUsersOrgs(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        users: {
          select: {
            user: {
              select: {
                email: true,
                id: true,
                sendSuccessEmails: true,
                sendFailureEmails: true,
                sendInfoEmails: true,
              },
            },
          },
        },
      },
    });
  }

  getDeletedOrganizations() {
    return this._organization.model.organization.findMany({
      where: { deletedAt: { not: null } },
      select: { id: true, deletedAt: true },
      orderBy: { deletedAt: 'asc' },
    });
  }

  // what scrubOrganizationContent still has to erase
  async countOrganizationContent(organizationId: string) {
    const where = { organizationId };
    const [posts, comments, automationRuns, conversations] = await Promise.all([
      this._content.model.post.count({
        where: { organizationId, content: { not: '' } },
      }),
      this._content.model.comments.count({
        where: { organizationId, content: { not: '' } },
      }),
      this._content.model.automationRun.count({
        where: { organizationId, text: { not: '' } },
      }),
      this._content.model.mastra_threads.count({
        where: { resourceId: where.organizationId, title: { not: '' } },
      }),
    ]);

    return { posts, comments, automationRuns, conversations };
  }

  // Erases what a deleted account wrote or received. Rows and dates stay, and
  // so do subscription and payment records. Safe to run again
  async scrubOrganizationContent(organizationId: string) {
    // Prisma drops an undefined filter, the writes below would reach everybody
    if (!organizationId) {
      throw new Error('An organization id is required');
    }
    const deleted = await this._organization.model.organization.findFirst({
      where: { id: organizationId, deletedAt: { not: null } },
      select: { id: true },
    });
    if (!deleted) {
      throw new Error(`Organization ${organizationId} is not deleted`);
    }

    const where = { organizationId };
    const model = this._content.model;

    await model.post.updateMany({
      where,
      data: {
        content: '',
        title: null,
        description: null,
        settings: null,
        image: null,
        note: null,
        error: null,
        releaseId: null,
        releaseURL: null,
      },
    });
    await model.comments.updateMany({
      where,
      data: { content: '', displayName: null, anchorQuote: null },
    });
    await model.postApproval.updateMany({ where, data: { comment: null } });
    await model.postAudit.updateMany({ where, data: { changes: null } });
    await model.errors.updateMany({ where, data: { message: '', body: '' } });
    await model.signatures.updateMany({ where, data: { content: '' } });
    await model.sets.updateMany({ where, data: { name: '', content: '' } });
    await model.tags.updateMany({
      where: { orgId: organizationId },
      data: { name: '' },
    });
    await model.webhooks.updateMany({ where, data: { name: '', url: '' } });
    await model.plugs.updateMany({ where, data: { data: '[]' } });
    await model.automation.updateMany({
      where,
      data: { name: '', data: '{}' },
    });
    await model.autoPost.updateMany({
      where,
      data: { title: '', content: null, url: '', lastUrl: '' },
    });
    await model.notifications.updateMany({
      where,
      data: { content: '', link: null },
    });
    await model.clipping.updateMany({
      where,
      data: { url: '', title: null, error: null, thumbnail: null },
    });
    await model.clippingClip.updateMany({
      where: { clipping: { organizationId } },
      data: {
        title: '',
        content: '',
        error: null,
        path: null,
        thumbnail: null,
      },
    });
    await model.thirdParty.updateMany({
      where,
      data: { name: '', apiKey: '' },
    });
    await model.gitHub.updateMany({
      where,
      data: { name: null, login: null, token: '' },
    });
    await model.integration.updateMany({
      where,
      data: { customName: null, additionalSettings: '[]' },
    });

    // customer names and commenters are unique, one placeholder for each row
    const customers = await model.customer.findMany({
      where: { orgId: organizationId },
      select: { id: true },
    });
    for (const { id } of customers) {
      await model.customer.update({
        where: { id },
        data: { name: id },
        select: { id: true },
      });
    }

    const runs = await model.automationRun.findMany({
      where,
      select: { id: true },
    });
    for (const { id } of runs) {
      await model.automationRun.update({
        where: { id },
        data: {
          senderId: id,
          senderName: null,
          recipientId: null,
          text: '',
          reason: null,
        },
        select: { id: true },
      });
    }

    const threads = await model.mastra_threads.findMany({
      where: { resourceId: organizationId },
      select: { id: true },
    });
    await model.mastra_messages.updateMany({
      where: {
        OR: [
          { resourceId: organizationId },
          { thread_id: { in: threads.map(({ id }) => id) } },
        ],
      },
      data: { content: '' },
    });
    await model.mastra_threads.updateMany({
      where: { resourceId: organizationId },
      data: { title: '', metadata: null },
    });
    await model.mastra_resources.updateMany({
      where: { id: organizationId },
      data: { workingMemory: null, metadata: Prisma.DbNull },
    });
    await this._organization.model.organization.update({
      where: { id: organizationId },
      data: { name: '', description: null, apiKey: null },
      select: { id: true },
    });
  }

  deleteOrganization(orgId: string) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  updateTeamMemberRole(orgId: string, userId: string, role: AssignableRole) {
    return this._userOrg.model.userOrganization.update({
      where: {
        userId_organizationId: {
          userId,
          organizationId: orgId,
        },
      },
      data: {
        role,
      },
      select: {
        id: true,
      },
    });
  }

  private revokeOAuthAuthorizations(orgId: string, userId: string) {
    return this._oauthAuth.model.oAuthAuthorization.updateMany({
      where: {
        organizationId: orgId,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async deleteTeamMember(orgId: string, userId: string) {
    await this.revokeOAuthAuthorizations(orgId, userId);

    return this._userOrg.model.userOrganization.delete({
      where: {
        userId_organizationId: {
          userId,
          organizationId: orgId,
        },
      },
    });
  }

  disableOrEnableNonSuperAdminUsers(orgId: string, disable: boolean) {
    return this._userOrg.model.userOrganization.updateMany({
      where: {
        organizationId: orgId,
        role: {
          not: Role.SUPERADMIN,
        },
      },
      data: {
        disabled: disable,
      },
    });
  }

  getShortlinkPreference(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        shortlink: true,
      },
    });
  }

  getAutoLinkPreview(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        autoLinkPreview: true,
      },
    });
  }

  updateAutoLinkPreview(orgId: string, autoLinkPreview: boolean) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        autoLinkPreview,
      },
      select: {
        autoLinkPreview: true,
      },
    });
  }

  updateShortlinkPreference(orgId: string, shortlink: ShortLinkPreference) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        shortlink,
      },
    });
  }

  getRequireApproval(orgId: string) {
    return this._organization.model.organization.findUnique({
      where: {
        id: orgId,
      },
      select: {
        requireApproval: true,
      },
    });
  }

  updateRequireApproval(orgId: string, requireApproval: boolean) {
    return this._organization.model.organization.update({
      where: {
        id: orgId,
      },
      data: {
        requireApproval,
      },
      select: {
        requireApproval: true,
      },
    });
  }
}
