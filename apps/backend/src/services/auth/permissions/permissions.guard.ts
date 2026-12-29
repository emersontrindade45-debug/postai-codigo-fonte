import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AppAbility,
  PermissionsService,
} from '@gitroom/backend/services/auth/permissions/permissions.service';
import {
  AbilityPolicy,
  CHECK_POLICIES_KEY,
  WRITE_ACCESS_KEY,
} from '@gitroom/backend/services/auth/permissions/permissions.ability';
import { Organization } from '@prisma/client';
import { Request } from 'express';
import { canWrite } from '@gitroom/helpers/auth/role.capabilities';
import { SubscriptionException } from './permission.exception.class';

@Injectable()
export class PoliciesGuard implements CanActivate {
  constructor(
    private _reflector: Reflector,
    private _authorizationService: PermissionsService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request: Request = context.switchToHttp().getRequest();

    // before the path shortcuts below, so they never skip the role check
    this.checkWriteRole(context, request);

    if (
      // the sign-in routes by their first segment: a route parameter (a
      // thread id like "auth-x") must not skip the policies of its route
      request.path.startsWith('/auth/') ||
      request.path.indexOf('/integrations/social-connect') > -1 ||
      request.path.indexOf('/integrations/provider') > -1
    ) {
      return true;
    }

    const policyHandlers =
      this._reflector.get<AbilityPolicy[]>(
        CHECK_POLICIES_KEY,
        context.getHandler()
      ) || [];

    if (!policyHandlers || !policyHandlers.length) {
      return true;
    }

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-expect-error
    const { org }: { org: Organization } = request;

    const refreshChannelId = typeof request.query?.refresh === 'string' ? request.query.refresh : undefined;

    // @ts-ignore
    const ability = await this._authorizationService.check(org.id, org.createdAt, org.users[0].role, policyHandlers, refreshChannelId);

    const item = policyHandlers.find(
      (handler) => !this.execPolicyHandler(handler, ability)
    );

    if (item) {
      throw new SubscriptionException({
        section: item[1],
        action: item[0],
      });
    }

    return true;
  }

  private checkWriteRole(context: ExecutionContext, request: Request) {
    // @ts-ignore
    const { org, user } = request;

    // routes without an organization (sign-in, payment webhooks, public pages)
    // have no member role, and platform admins keep their access
    if (!org || user?.isSuperAdmin) {
      return;
    }

    const needsWriteRole =
      this._reflector.get<boolean | undefined>(
        WRITE_ACCESS_KEY,
        context.getHandler()
      ) ?? ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method);

    if (needsWriteRole && !canWrite(org.users?.[0]?.role)) {
      // not HttpForbiddenException: its filter signs the user out
      throw new ForbiddenException('Your role does not allow this action');
    }
  }

  private execPolicyHandler(handler: AbilityPolicy, ability: AppAbility) {
    return ability.can(handler[0], handler[1]);
  }
}
