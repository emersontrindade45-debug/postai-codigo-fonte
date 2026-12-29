'use client';

import { FC, useCallback, useState } from 'react';
import useSWR from 'swr';
import { FormProvider, useForm } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { Button } from '@gitroom/react/form/button';
import { Textarea } from '@gitroom/react/form/textarea';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { canApprove } from '@gitroom/helpers/auth/role.capabilities';
import { usePreviewComments } from '@gitroom/frontend/components/preview/preview.comments.context';

interface Approval {
  id: string;
  decision: 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  comment: string | null;
  createdAt: string;
  user: { name: string | null } | null;
}

const usePostApprovalStatus = (postId: string) => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    const response = await fetch(`/posts/${postId}`);
    return (await response.json())?.posts?.[0]?.approvalStatus;
  }, [postId]);

  return useSWR<string>(`post-approval-status-${postId}`, load);
};

const usePostApprovals = (postId: string) => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch(`/posts/${postId}/approvals`)).json();
  }, [postId]);

  return useSWR<Approval[]>(`post-approvals-${postId}`, load);
};

const ApprovalPanel: FC<{ postId: string }> = ({ postId }) => {
  const t = useT();
  const user = useUser();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data: status, mutate: mutateStatus } = usePostApprovalStatus(postId);
  const { data: approvals, mutate: mutateApprovals } = usePostApprovals(postId);
  const [loading, setLoading] = useState(false);
  const form = useForm({ values: { comment: '' } });

  const decide = useCallback(
    async (action: 'approve' | 'reject') => {
      const comment = form.getValues('comment').trim();
      if (action === 'reject' && !comment) {
        toaster.show(
          t('approval_comment_required', 'Write a comment to reject the post'),
          'warning'
        );
        return;
      }

      setLoading(true);
      try {
        const response = await fetch(`/posts/${postId}/${action}`, {
          method: 'POST',
          body: JSON.stringify(comment ? { comment } : {}),
        });

        if (!response.ok) {
          toaster.show(
            t('approval_failed', 'Could not save, please try again'),
            'warning'
          );
          return;
        }

        form.reset({ comment: '' });
      } finally {
        // someone else may have decided in the meantime, show what is stored
        await Promise.all([mutateStatus(), mutateApprovals()]);
        setLoading(false);
      }
    },
    [postId, mutateStatus, mutateApprovals]
  );

  const decisions = {
    SUBMITTED: t('approval_submitted', 'Sent for approval'),
    APPROVED: t('approval_approved', 'Approved'),
    REJECTED: t('approval_rejected', 'Rejected'),
  };

  if (status !== 'PENDING' && !approvals?.length) {
    return null;
  }

  return (
    <div className="bg-newBgColorInner border border-newTableBorder rounded-[12px] p-[20px] flex flex-col gap-[12px]">
      <div className="text-[18px] font-[600]">
        {t('approval_settings', 'Post Approval')}
      </div>
      {status === 'PENDING' && (
        <div className="text-[14px] text-yellow-500">
          {t('approval_waiting', 'Waiting for approval')}
        </div>
      )}
      {status === 'PENDING' && canApprove(user?.role) && (
        <FormProvider {...form}>
          <Textarea
            label={t('approval_comment', 'Comment')}
            name="comment"
            className="!min-h-[90px] resize-none"
            maxLength={1000}
          />
          <div className="flex justify-end gap-[10px] -mt-[14px]">
            <Button
              type="button"
              secondary={true}
              disabled={loading}
              onClick={() => decide('reject')}
            >
              {t('approval_reject', 'Reject')}
            </Button>
            <Button
              type="button"
              loading={loading}
              onClick={() => decide('approve')}
            >
              {t('approve', 'Approve')}
            </Button>
          </div>
        </FormProvider>
      )}
      {!!approvals?.length && (
        <div className="flex flex-col gap-[10px]">
          <div className="text-[14px] font-[600]">
            {t('approval_history', 'History')}
          </div>
          {approvals.map((approval) => (
            <div key={approval.id} className="flex flex-col gap-[4px]">
              <div className="text-[14px]">{decisions[approval.decision]}</div>
              {!!approval.comment && (
                <div className="text-[14px] whitespace-pre-wrap break-words">
                  {approval.comment}
                </div>
              )}
              <div className="text-[12px] text-textItemBlur">
                {approval.user?.name ? `${approval.user.name} · ` : ''}
                {newDayjs(approval.createdAt).format('MMM D, YYYY HH:mm')}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// the preview is a public link, only members of the organization see approval
export const ApprovalComponents: FC = () => {
  const user = useUser();
  const { postIds, organizationId } = usePreviewComments();

  if (!user?.id || user?.orgId !== organizationId) {
    return null;
  }

  return <ApprovalPanel postId={postIds[0]} />;
};
