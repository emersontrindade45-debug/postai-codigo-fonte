import { Command, Option } from 'nestjs-command';
import { Injectable } from '@nestjs/common';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { ClippingService } from '@gitroom/nestjs-libraries/database/prisma/clipping/clipping.service';

@Injectable()
export class PurgeDeletedAccounts {
  constructor(
    private _organizationService: OrganizationService,
    private _mediaService: MediaService,
    private _clippingService: ClippingService
  ) {}

  @Command({
    command: 'accounts:purge-deleted',
    describe:
      'Summarizes what deleted accounts still keep. Erases their content only with --apply, which cannot be undone',
  })
  async purge(
    @Option({ name: 'apply', type: 'boolean', default: false })
    apply: boolean
  ) {
    const organizations =
      await this._organizationService.getDeletedOrganizations();
    let failed = 0;

    for (const { id, deletedAt } of organizations) {
      // one that fails must not stop the ones after it
      try {
        const left = await this._mediaService.previewOrganizationRemoval(id);
        console.log(id, deletedAt?.toISOString(), JSON.stringify(left));

        if (apply) {
          await this._clippingService.removeOrganizationClippingFiles(id);
          await this._mediaService.removeOrganizationFiles(id);
          console.log(id, 'erased');
        }
      } catch (err) {
        failed++;
        console.error(id, 'failed', err);
      }
    }

    console.log(
      `${organizations.length} deleted organizations, ${failed} failed. ${
        apply ? 'Done' : 'Nothing was changed, run again with --apply to erase'
      }`
    );
    return true;
  }
}
