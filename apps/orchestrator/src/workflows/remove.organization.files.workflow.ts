import { proxyActivities } from '@temporalio/workflow';
import { MediaActivity } from '@gitroom/orchestrator/activities/media.activity';
import { ClippingActivity } from '@gitroom/orchestrator/activities/clipping.activity';

// Removing is idempotent, so a storage outage is simply waited out. A large
// organization takes long: every batch looks for the file in everybody else's
const options = {
  startToCloseTimeout: '6 hours',
  taskQueue: 'main',
  retry: {
    maximumAttempts: 20,
    backoffCoefficient: 2,
    initialInterval: '1 minute',
    maximumInterval: '6 hours',
  },
} as const;

const { removeOrganizationFiles } = proxyActivities<MediaActivity>(options);
const { removeOrganizationClippingFiles } =
  proxyActivities<ClippingActivity>(options);

export async function removeOrganizationFilesWorkflow({
  organizationId,
}: {
  organizationId: string;
}) {
  await removeOrganizationClippingFiles({ organizationId });
  await removeOrganizationFiles(organizationId);
}
