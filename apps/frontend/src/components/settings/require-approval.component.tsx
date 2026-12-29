'use client';

import React, { useCallback } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Slider } from '@gitroom/react/form/slider';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { isAdminRole } from '@gitroom/helpers/auth/role.capabilities';

interface RequireApprovalResponse {
  requireApproval: boolean;
}

export const useRequireApproval = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/settings/require-approval')).json();
  }, []);

  return useSWR<RequireApprovalResponse>('require-approval', load);
};

const RequireApprovalComponent = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const user = useUser();
  const { data, isLoading, mutate } = useRequireApproval();

  const handleChange = useCallback(
    async (value: 'on' | 'off') => {
      const requireApproval = value === 'on';
      const response = await fetch('/settings/require-approval', {
        method: 'POST',
        body: JSON.stringify({ requireApproval }),
      });

      if (!response.ok) {
        toaster.show(
          t('approval_failed', 'Could not save, please try again'),
          'warning'
        );
        return;
      }

      mutate({ requireApproval });
      toaster.show(t('settings_updated', 'Settings updated'), 'success');
    },
    [fetch, mutate, toaster, t]
  );

  if (!isAdminRole(user?.role) || isLoading) {
    return null;
  }

  return (
    <div className="my-[16px] mt-[16px] bg-sixth border-fifth border rounded-[4px] p-[24px] flex flex-col gap-[24px]">
      <div className="mt-[4px]">{t('approval_settings', 'Post Approval')}</div>
      <div className="flex items-center justify-between gap-[24px]">
        <div className="flex flex-col flex-1">
          <div className="text-[14px]">
            {t('approval_require', 'Require approval')}
          </div>
          <div className="text-[12px] text-textItemBlur">
            {t(
              'approval_require_description',
              'Posts from editors, the API and automations wait for an approver before they are published.'
            )}
          </div>
        </div>
        <Slider
          value={data?.requireApproval ? 'on' : 'off'}
          onChange={handleChange}
          label={t('approval_require', 'Require approval')}
          fill={true}
        />
      </div>
    </div>
  );
};

export default RequireApprovalComponent;
