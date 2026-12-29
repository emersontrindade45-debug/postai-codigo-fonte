import { Injectable } from '@nestjs/common';
import { escape as escapeHtml } from 'lodash';
import { AgenciesRepository } from '@gitroom/nestjs-libraries/database/prisma/agencies/agencies.repository';
import { User } from '@prisma/client';
import { CreateAgencyDto } from '@gitroom/nestjs-libraries/dtos/agencies/create.agency.dto';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';

// The text of an agency is typed by any user, and goes into an email
const escapeAgencyBody = (body: CreateAgencyDto): CreateAgencyDto => ({
  ...body,
  name: escapeHtml(body.name),
  website: escapeHtml(body.website),
  facebook: escapeHtml(body.facebook),
  instagram: escapeHtml(body.instagram),
  twitter: escapeHtml(body.twitter),
  linkedIn: escapeHtml(body.linkedIn),
  youtube: escapeHtml(body.youtube),
  tiktok: escapeHtml(body.tiktok),
  logo: { ...body.logo, path: escapeHtml(body.logo?.path) },
  shortDescription: escapeHtml(body.shortDescription),
  description: escapeHtml(body.description),
  niches: (body.niches || []).map((niche) => escapeHtml(niche)),
});

@Injectable()
export class AgenciesService {
  constructor(
    private _agenciesRepository: AgenciesRepository,
    private _notificationService: NotificationService
  ) {}
  getAgencyByUser(user: User) {
    return this._agenciesRepository.getAgencyByUser(user);
  }

  getCount() {
    return this._agenciesRepository.getCount();
  }

  getAllAgencies() {
    return this._agenciesRepository.getAllAgencies();
  }

  getAllAgenciesSlug() {
    return this._agenciesRepository.getAllAgenciesSlug();
  }

  getAgencyInformation(agency: string) {
    return this._agenciesRepository.getAgencyInformation(agency);
  }

  // Only what the public pages show: no owner, no internal fields
  async getPublicAgencies() {
    const agencies = await this._agenciesRepository.getAllAgencies();
    return agencies.map((agency) => this.toPublicAgency(agency));
  }

  async getPublicAgency(slug: string) {
    const agency = await this._agenciesRepository.getAgencyInformation(slug);
    return agency ? this.toPublicAgency(agency) : null;
  }

  private toPublicAgency(
    agency: NonNullable<
      Awaited<ReturnType<AgenciesRepository['getAgencyInformation']>>
    >
  ) {
    return {
      name: agency.name,
      slug: agency.slug,
      website: agency.website,
      facebook: agency.facebook,
      instagram: agency.instagram,
      twitter: agency.twitter,
      linkedIn: agency.linkedIn,
      youtube: agency.youtube,
      tiktok: agency.tiktok,
      shortDescription: agency.shortDescription,
      description: agency.description,
      logo: agency.logo ? { path: agency.logo.path } : null,
      niches: agency.niches.map((niche) => niche.niche),
    };
  }

  async approveOrDecline(email: string, action: string, id: string) {
    await this._agenciesRepository.approveOrDecline(action, id);
    const agency = await this._agenciesRepository.getAgencyById(id);

    if (action === 'approve') {
      await this._notificationService.sendEmail(
        agency?.user?.email!,
        'Sua agência foi aprovada e adicionada ao Post.aí 🚀',
        `
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sua agência foi aprovada e adicionada ao Post.aí 🚀</title>
</head>

<body style="font-family: Arial, sans-serif; margin: 0; padding: 0;">
  Olá, <br /><br />
  A sua agência ${agency?.name} foi adicionada ao Post.aí!<br />
  Você pode <a href="${process.env.FRONTEND_URL}/agencies/${agency?.slug}">vê-la aqui</a><br />
  Ela vai aparecer na página principal de agências do Post.aí nas próximas 24 horas.<br /><br />
</body>
</html>`
      );

      return;
    }

    await this._notificationService.sendEmail(
      agency?.user?.email!,
      'Sua agência não foi aprovada 😔',
      `
<html lang="pt-BR">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sua agência não foi aprovada</title>
</head>

<body style="font-family: Arial, sans-serif; margin: 0; padding: 0;">
  Olá, <br /><br />
  A sua agência ${agency?.name} não foi aprovada no Post.aí.<br />
  Se você acha que houve um engano, responda este e-mail e nos conte.
</body>
</html>`
    );

    return;
  }

  async createAgency(user: User, rawBody: CreateAgencyDto) {
    const agency = await this._agenciesRepository.createAgency(user, rawBody);
    const body = escapeAgencyBody(rawBody);
    // the sender address of the system is often a no-reply, so the notice can go to its own address
    await this._notificationService.sendEmail(
      process.env.AGENCY_NOTIFY_EMAIL || process.env.EMAIL_FROM_ADDRESS!,
      'New agency created',
      `
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Email Template</title>
</head>

<body style="font-family: Arial, sans-serif; margin: 0; padding: 0; background-color: #f4f4f4;">
    <table align="center" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; background-color: #ffffff; margin-top: 20px; border: 1px solid #ddd;">
        <tr>
            <td style="padding: 0 20px 20px 20px; text-align: center;">
                <!-- Website -->
                <a href="${
                  body.website
                }" style="text-decoration: none; color: #007bff;">${
        body.website
      }</a>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px; text-align: center;">
                <!-- Social Media Links -->
                <p style="margin: 10px 0; font-size: 16px;">
                    Social Medias:
                    <a href="${
                      body.facebook
                    }" style="margin: 0 10px; text-decoration: none; color: #007bff;">${
        body.facebook
      }</a><br />
                    <a href="${
                      body.instagram
                    }" style="margin: 0 10px; text-decoration: none; color: #007bff;">${
        body.instagram
      }</a><br />
                    <a href="${
                      body.twitter
                    }" style="margin: 0 10px; text-decoration: none; color: #007bff;">${
        body.twitter
      }</a><br />
                    <a href="${
                      body.linkedIn
                    }" style="margin: 0 10px; text-decoration: none; color: #007bff;">${
        body.linkedIn
      }</a><br />
                    <a href="${
                      body.youtube
                    }" style="margin: 0 10px; text-decoration: none; color: #007bff;">${
        body.youtube
      }</a><br />
                    <a href="${
                      body.tiktok
                    }" style="margin: 0 10px; text-decoration: none; color: #007bff;">${
        body.tiktok
      }</a>
                </p>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px;">
                <!-- Short Description -->
                <h2 style="text-align: center; color: #333;">Logo</h2>
                <p style="text-align: center; color: #555; font-size: 16px;">
                  <img src="${body.logo.path}" width="60" height="60" />
                </p>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px;">
                <!-- Short Description -->
                <h2 style="text-align: center; color: #333;">Name</h2>
                <p style="text-align: center; color: #555; font-size: 16px;">${
                  body.name
                }</p>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px;">
                <!-- Short Description -->
                <h2 style="text-align: center; color: #333;">Short Description</h2>
                <p style="text-align: center; color: #555; font-size: 16px;">${
                  body.shortDescription
                }</p>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px;">
                <!-- Description -->
                <h2 style="text-align: center; color: #333;">Description</h2>
                <p style="text-align: center; color: #555; font-size: 16px;">${
                  body.description
                }</p>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px;">
                <!-- Niches -->
                <h2 style="text-align: center; color: #333;">Niches</h2>
                <p style="text-align: center; color: #555; font-size: 16px;">${body.niches.join(
                  ','
                )}</p>
            </td>
        </tr>
        <tr>
            <td style="padding: 20px; text-align: center; background-color: #000;">
                <a href="${process.env.FRONTEND_URL}/agencies/action/approve/${
                  agency.id
                }" style="margin: 0 10px; text-decoration: none; color: #007bff;">To approve click here</a><br /><br /><br />
                <a href="${process.env.FRONTEND_URL}/agencies/action/decline/${
                  agency.id
                }" style="margin: 0 10px; text-decoration: none; color: #007bff;">To decline click here</a><br /><br /><br />
            </td>
        </tr>
        <tr>
            <td style="padding: 20px; text-align: center; background-color: #f4f4f4;">
                <p style="color: #777; font-size: 14px;">&copy; 2024 Your Gitroom Limited All rights reserved.</p>
            </td>
        </tr>
    </table>
</body>

</html>
    `
    );
    return agency;
  }
}
