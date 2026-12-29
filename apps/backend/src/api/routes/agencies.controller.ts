import {
  Body,
  Controller,
  Get,
  HttpException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { User } from '@prisma/client';
import { ApiTags } from '@nestjs/swagger';
import { AgenciesService } from '@gitroom/nestjs-libraries/database/prisma/agencies/agencies.service';
import { CreateAgencyDto } from '@gitroom/nestjs-libraries/dtos/agencies/create.agency.dto';

@ApiTags('Agencies')
@Controller('/agencies')
export class AgenciesController {
  constructor(private _agenciesService: AgenciesService) {}

  @Get('/self')
  async getSelf(@GetUserFromRequest() user: User) {
    return (await this._agenciesService.getAgencyByUser(user)) || {};
  }

  @Post('/')
  async createAgency(
    @GetUserFromRequest() user: User,
    @Body() body: CreateAgencyDto
  ) {
    return this._agenciesService.createAgency(user, body);
  }

  @Patch('/:id/:action')
  async approveOrDecline(
    @GetUserFromRequest() user: User,
    @Param('id') id: string,
    @Param('action') action: string
  ) {
    if (!user.isSuperAdmin) {
      throw new HttpException('Unauthorized', 400);
    }

    if (action !== 'approve' && action !== 'decline') {
      throw new HttpException('Invalid action', 400);
    }

    await this._agenciesService.approveOrDecline(user.email, action, id);
    return { success: true };
  }
}
