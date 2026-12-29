'use client';

import React, { FC, Fragment, useCallback, useState } from 'react';
import useSWR from 'swr';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { newDayjs } from '@gitroom/frontend/components/layout/set.timezone';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';

interface AuditRecord {
  id: string;
  action:
    | 'CREATED'
    | 'UPDATED'
    | 'DELETED'
    | 'APPROVED'
    | 'REJECTED'
    | 'PUBLISHED'
    | 'FAILED';
  origin:
    | 'WEB'
    | 'API'
    | 'CLI'
    | 'MCP'
    | 'AUTOPOST'
    | 'CLIPPING'
    | 'SYSTEM'
    | 'UNKNOWN';
  changes: string | null;
  createdAt: string;
  user: { name: string | null; email: string } | null;
  post: {
    id: string;
    publishDate: string;
    content: string;
    integration: { name: string };
  };
}

interface AuditChanges {
  content?: { before: string[]; after: string[] };
  publishDate?: { before: string; after: string };
  media?: { before: string[]; after: string[] };
  delay?: { before: number[]; after: number[] };
  tags?: { before: string[]; after: string[] };
  state?: { before: string; after: string };
  channel?: { before: string; after: string };
  repeat?: { before: number | null; after: number | null };
  settings?: string[];
  automation?: true;
}

const useAudit = (page: number) => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    const response = await fetch(`/settings/audit?page=${page}`);
    if (!response.ok) {
      throw new Error('Could not load the audit log');
    }
    return response.json();
  }, [page]);

  return useSWR<{ audits: AuditRecord[]; hasMore: boolean }>(
    `audit-${page}`,
    load
  );
};

const toText = (content: string) =>
  stripHtmlValidation('none', content, false, true, false);

const formatDate = (date: string) => newDayjs(date).format('DD/MM/YYYY HH:mm');

const AuditChangesList: FC<{ changes: string | null }> = ({ changes }) => {
  const t = useT();

  if (!changes) {
    return <div>{t('audit_no_details', 'Details were not recorded')}</div>;
  }

  const data: AuditChanges = JSON.parse(changes);
  const none = '—';
  const list = (values: string[]) => values.join(', ') || none;
  const fileNames = (paths: string[]) =>
    list(paths.map((path) => path.split('/').pop()!));
  const states: Record<string, string> = {
    DRAFT: t('audit_draft', 'Draft'),
    QUEUE: t('audit_scheduled', 'Scheduled'),
    PUBLISHED: t('audit_published', 'Published'),
    ERROR: t('audit_failed', 'Publishing failed'),
  };
  const state = (value: string) => states[value] || value;

  const rows: { label: string; before?: string; after: string }[] = [
    ...(data.content
      ? [
          {
            label: t('audit_field_content', 'Text'),
            before: data.content.before.map(toText).join('\n\n') || none,
            after: data.content.after.map(toText).join('\n\n') || none,
          },
        ]
      : []),
    ...(data.publishDate
      ? [
          {
            label: t('audit_field_publish_date', 'Publish date'),
            before: formatDate(data.publishDate.before),
            after: formatDate(data.publishDate.after),
          },
        ]
      : []),
    ...(data.media
      ? [
          {
            label: t('audit_field_media', 'Media'),
            ...(fileNames(data.media.before) === fileNames(data.media.after)
              ? { after: t('audit_changed', 'Changed') }
              : {
                  before: fileNames(data.media.before),
                  after: fileNames(data.media.after),
                }),
          },
        ]
      : []),
    ...(data.delay
      ? [
          {
            label: t('audit_field_delay', 'Comment delay (minutes)'),
            before: data.delay.before.slice(1).join(', ') || none,
            after: data.delay.after.slice(1).join(', ') || none,
          },
        ]
      : []),
    ...(data.tags
      ? [
          {
            label: t('audit_field_tags', 'Tags'),
            before: list(data.tags.before),
            after: list(data.tags.after),
          },
        ]
      : []),
    ...(data.state
      ? [
          {
            label: t('audit_field_state', 'Status'),
            before: state(data.state.before),
            after: state(data.state.after),
          },
        ]
      : []),
    ...(data.repeat
      ? [
          {
            label: t('audit_field_repeat', 'Repeat (days)'),
            before: String(data.repeat.before ?? none),
            after: String(data.repeat.after ?? none),
          },
        ]
      : []),
    ...(data.channel
      ? [
          {
            label: t('audit_field_channel', 'Channel'),
            before: data.channel.before,
            after: data.channel.after,
          },
        ]
      : []),
    // only that they changed: the values are not shown
    ...(data.settings
      ? [
          {
            label: t('audit_field_settings', 'Network settings'),
            after: list(data.settings),
          },
        ]
      : []),
    ...(data.automation
      ? [
          {
            label: t('audit_field_automation', 'Automation'),
            after: t('audit_changed', 'Changed'),
          },
        ]
      : []),
  ];

  if (!rows.length) {
    return <div>{t('audit_no_changes', 'No changes')}</div>;
  }

  return (
    <div className="flex flex-col gap-[12px]">
      {rows.map((row) => (
        <div key={row.label} className="flex flex-col gap-[4px]">
          <div className="font-[600]">{row.label}</div>
          {row.before !== undefined ? (
            <div className="grid grid-cols-2 mobile:grid-cols-1 gap-[12px]">
              <div className="whitespace-pre-wrap break-words">
                <div className="text-textItemBlur">
                  {t('audit_before', 'Before')}
                </div>
                {row.before}
              </div>
              <div className="whitespace-pre-wrap break-words">
                <div className="text-textItemBlur">
                  {t('audit_after', 'After')}
                </div>
                {row.after}
              </div>
            </div>
          ) : (
            <div className="break-words">{row.after}</div>
          )}
        </div>
      ))}
    </div>
  );
};

const AuditRow: FC<{ record: AuditRecord }> = ({ record }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const edited = record.action === 'UPDATED';

  const actions: Record<AuditRecord['action'], string> = {
    CREATED: t('audit_created', 'Created'),
    UPDATED: t('audit_updated', 'Edited'),
    DELETED: t('audit_deleted', 'Deleted'),
    APPROVED: t('audit_approved', 'Approved'),
    REJECTED: t('audit_rejected', 'Rejected'),
    PUBLISHED: t('audit_published', 'Published'),
    FAILED: t('audit_failed', 'Publishing failed'),
  };
  const origins: Record<AuditRecord['origin'], string> = {
    WEB: 'Web',
    API: t('audit_origin_api', 'Public API'),
    CLI: 'CLI',
    MCP: 'MCP',
    AUTOPOST: t('auto_post', 'Auto Post'),
    CLIPPING: t('audit_origin_clipping', 'Clipping'),
    SYSTEM: t('audit_origin_system', 'System'),
    UNKNOWN: t('audit_origin_unknown', 'Unknown'),
  };

  return (
    <Fragment>
      <tr
        className={edited ? 'cursor-pointer hover:bg-boxHover' : ''}
        onClick={edited ? () => setOpen(!open) : undefined}
      >
        <td>{formatDate(record.createdAt)}</td>
        <td>
          {record.user?.name || record.user?.email || origins[record.origin]}
        </td>
        <td>
          {edited ? (
            <button type="button" className="underline" aria-expanded={open}>
              {actions[record.action]}
            </button>
          ) : (
            actions[record.action]
          )}
        </td>
        <td>{record.post.integration.name}</td>
        <td>
          <div className="max-w-[240px] truncate">
            {toText(record.post.content)}
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={5}>
            <AuditChangesList changes={record.changes} />
          </td>
        </tr>
      )}
    </Fragment>
  );
};

const AuditPage: FC<{ page: number; last: boolean; loadMore: () => void }> = ({
  page,
  last,
  loadMore,
}) => {
  const t = useT();
  const { data, error, isLoading } = useAudit(page);

  if (isLoading || error || (page === 0 && !data?.audits.length)) {
    return (
      <tbody>
        <tr>
          <td colSpan={5}>
            {isLoading ? (
              <LoadingComponent />
            ) : error ? (
              t('audit_load_failed', 'Could not load the audit log')
            ) : (
              t('audit_empty', 'No records yet')
            )}
          </td>
        </tr>
      </tbody>
    );
  }

  return (
    <tbody>
      {data?.audits.map((record) => (
        <AuditRow key={record.id} record={record} />
      ))}
      {last && data?.hasMore && (
        <tr>
          <td colSpan={5}>
            <Button type="button" onClick={loadMore}>
              {t('load_more', 'Load more')}
            </Button>
          </td>
        </tr>
      )}
    </tbody>
  );
};

export const AuditComponent = () => {
  const t = useT();
  const [pages, setPages] = useState(1);
  const loadMore = useCallback(() => setPages((current) => current + 1), []);

  return (
    <div className="flex flex-col">
      <h3 className="text-[20px]">{t('audit_log', 'Audit log')}</h3>
      <div className="text-textItemBlur mt-[4px]">
        {t(
          'audit_log_description',
          'Who created, edited, approved and published posts'
        )}
      </div>
      <div className="my-[16px] bg-sixth border-fifth border rounded-[4px] overflow-x-auto">
        <table className="table1">
          <thead>
            <tr>
              <th>{t('audit_date', 'Date')}</th>
              <th>{t('audit_who', 'Who')}</th>
              <th>{t('audit_action', 'Action')}</th>
              <th>{t('audit_field_channel', 'Channel')}</th>
              <th>{t('audit_post', 'Post')}</th>
            </tr>
          </thead>
          {Array.from({ length: pages }, (_, page) => (
            <AuditPage
              key={page}
              page={page}
              last={page === pages - 1}
              loadMore={loadMore}
            />
          ))}
        </table>
      </div>
    </div>
  );
};
