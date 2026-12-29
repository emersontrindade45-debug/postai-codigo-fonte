import { AssignableRole } from '@gitroom/helpers/auth/role.capabilities';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { Organization, User } from '@prisma/client';
import { CheckPolicies } from '@gitroom/backend/services/auth/permissions/permissions.ability';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { AddTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/add.team.member.dto';
import { AdminAddTeamMemberDto } from '@gitroom/nestjs-libraries/dtos/settings/admin.add.team.member.dto';
import { UpdateTeamMemberRoleDto } from '@gitroom/nestjs-libraries/dtos/settings/update.team.member.role.dto';
import { ShortlinkPreferenceDto } from '@gitroom/nestjs-libraries/dtos/settings/shortlink-preference.dto';
import { RequireApprovalDto } from '@gitroom/nestjs-libraries/dtos/settings/require-approval.dto';
import { AutoLinkPreviewDto } from '@gitroom/nestjs-libraries/dtos/settings/auto-link-preview.dto';
import { ApiTags } from '@nestjs/swagger';
import { AuthorizationActions, Sections } from '@gitroom/backend/services/auth/permissions/permission.exception.class';

import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { PostAuditQueryDto } from '@gitroom/nestjs-libraries/dtos/settings/post.audit.query.dto';

@ApiTags('Settings')
@Controller('/settings')
export class SettingsController {
  constructor(
    private _organizationService: OrganizationService,
    private _postsService: PostsService
  ) {}

  @Get('/audit')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async getAudit(
    @GetOrgFromRequest() org: Organization,
    @Query() query: PostAuditQueryDto
  ) {
    return this._postsService.getAudits(org.id, query.page || 0);
  }

  @Get('/team')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.TEAM_MEMBERS],
    [AuthorizationActions.Create, Sections.ADMIN]
  )
  async getTeam(@GetOrgFromRequest() org: Organization) {
    return this._organizationService.getTeam(org.id);
  }

  @Post('/team')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.TEAM_MEMBERS],
    [AuthorizationActions.Create, Sections.ADMIN]
  )
  async inviteTeamMember(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Body() body: AddTeamMemberDto
  ) {
    return this._organizationService.inviteTeamMember(org, user, body);
  }

  @Post('/team/add')
  async addTeamMember(
    @GetUserFromRequest() user: User,
    @GetOrgFromRequest() org: Organization,
    @Body() body: AdminAddTeamMemberDto
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    return this._organizationService.addTeamMemberByEmail(org, body);
  }

  @Put('/team/:id')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.TEAM_MEMBERS],
    [AuthorizationActions.Create, Sections.ADMIN]
  )
  updateTeamMemberRole(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: UpdateTeamMemberRoleDto
  ) {
    return this._organizationService.updateTeamMemberRole(
      org,
      id,
      body.role as AssignableRole
    );
  }

  @Delete('/team/:id')
  @CheckPolicies(
    [AuthorizationActions.Create, Sections.TEAM_MEMBERS],
    [AuthorizationActions.Create, Sections.ADMIN]
  )
  deleteTeamMember(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._organizationService.deleteTeamMember(org, id);
  }

  @Get('/shortlink')
  async getShortlinkPreference(@GetOrgFromRequest() org: Organization) {
    return this._organizationService.getShortlinkPreference(org.id);
  }

  @Post('/shortlink')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async updateShortlinkPreference(
    @GetOrgFromRequest() org: Organization,
    @Body() body: ShortlinkPreferenceDto
  ) {
    return this._organizationService.updateShortlinkPreference(
      org.id,
      body.shortlink
    );
  }

  @Get('/require-approval')
  async getRequireApproval(@GetOrgFromRequest() org: Organization) {
    return this._organizationService.getRequireApproval(org.id);
  }

  @Post('/require-approval')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async updateRequireApproval(
    @GetOrgFromRequest() org: Organization,
    @Body() body: RequireApprovalDto
  ) {
    return this._organizationService.updateRequireApproval(
      org.id,
      body.requireApproval
    );
  }

  @Get('/auto-link-preview')
  async getAutoLinkPreview(@GetOrgFromRequest() org: Organization) {
    return this._organizationService.getAutoLinkPreview(org.id);
  }

  @Post('/auto-link-preview')
  @CheckPolicies([AuthorizationActions.Create, Sections.ADMIN])
  async updateAutoLinkPreview(
    @GetOrgFromRequest() org: Organization,
    @Body() body: AutoLinkPreviewDto
  ) {
    return this._organizationService.updateAutoLinkPreview(
      org.id,
      body.autoLinkPreview
    );
  }
}
