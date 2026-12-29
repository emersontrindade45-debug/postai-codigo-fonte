'use client';

import React, { FC, useCallback, useState } from 'react';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

// The link of the email only opens this page: the decision is the button
export const AgencyAction: FC<{ action: string; id: string }> = ({
  action,
  id,
}) => {
  const t = useT();
  const fetch = useFetch();
  const user = useUser();
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>(
    'idle'
  );
  const approve = action === 'approve';

  const confirm = useCallback(async () => {
    setState('loading');
    const response = await fetch(
      `/agencies/${encodeURIComponent(id)}/${action}`,
      { method: 'PATCH' }
    );
    setState(response.ok ? 'done' : 'error');
  }, [fetch, id, action]);

  if (!user?.isSuperAdmin) {
    return (
      <div className="text-textColor p-[20px]">
        {t('agency_no_access', 'You do not have access to this page.')}
      </div>
    );
  }

  if (action !== 'approve' && action !== 'decline') {
    return <div className="text-textColor p-[20px]">
        {t('agency_invalid_action', 'Invalid action.')}
      </div>;
  }

  return (
    <div className="text-textColor p-[20px] flex flex-col gap-[16px] items-start">
      <div className="text-[20px] font-[600]">
        {approve
          ? t('agency_approve_title', 'Approve agency')
          : t('agency_decline_title', 'Decline agency')}
      </div>
      {state === 'done' ? (
        <div>
          {approve
            ? t(
                'agency_approve_done',
                'Agency approved. The owner received an e-mail.'
              )
            : t(
                'agency_decline_done',
                'Agency declined. The owner received an e-mail.'
              )}
        </div>
      ) : (
        <>
          <div>
            {approve
              ? t(
                  'agency_approve_text',
                  'The agency will appear on the public list and the owner receives an e-mail.'
                )
              : t(
                  'agency_decline_text',
                  'The agency will not appear on the public list and the owner receives an e-mail.'
                )}
          </div>
          {state === 'error' && (
            <div className="text-red-400">
              {t(
                'agency_action_error',
                'Could not save. Check that the link is right and try again.'
              )}
            </div>
          )}
          <Button onClick={confirm} loading={state === 'loading'}>
            {approve
              ? t('agency_approve_button', 'Approve')
              : t('agency_decline_button', 'Decline')}
          </Button>
        </>
      )}
    </div>
  );
};
