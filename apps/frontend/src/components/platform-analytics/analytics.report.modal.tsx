'use client';

import {
  FC,
  MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import useSWR from 'swr';
import dayjs from 'dayjs';
import { uniqBy } from 'lodash';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Button } from '@gitroom/react/form/button';
import { Select } from '@gitroom/react/form/select';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { formatMetric } from '@gitroom/frontend/components/platform-analytics/analytics.metric';
import {
  buildReportCsv,
  loadReport,
  ReportNotes,
  ReportSource,
  reportFileName,
} from '@gitroom/frontend/components/platform-analytics/analytics.report';
import { ReportPrint } from '@gitroom/frontend/components/platform-analytics/analytics.report.print';

const NO_CLIENT = 'none';

interface ReportIntegration extends ReportSource {
  type: string;
  customer?: { id: string; name: string };
}

// generation is 0 until the report is asked for, and a new one each time.
// `current` moves on when the choice changes or the window closes, and the
// load still running stops asking.
const useReportData = (
  channels: ReportIntegration[],
  days: number,
  generation: number,
  current: MutableRefObject<number>
) => {
  const fetch = useFetch();
  const [loaded, setLoaded] = useState(0);
  useEffect(
    () => () => {
      current.current++;
    },
    []
  );

  const load = useCallback(async () => {
    setLoaded(0);
    return loadReport({
      channels,
      days,
      fetch,
      format: (value, metric) => formatMetric(value, metric, false),
      isStale: () => current.current !== generation,
      onProgress: setLoaded,
    });
  }, [channels, days, generation]);

  const { data, isValidating } = useSWR(
    generation
      ? `analytics-report-${generation}-${days}-${channels
          .map((c) => c.id)
          .join(',')}`
      : null,
    load,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      revalidateIfStale: false,
      revalidateOnMount: true,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
    }
  );

  return { data, isLoading: isValidating, loaded };
};

export const AnalyticsReportModal: FC<{
  integrationId: string;
  days: number;
}> = (props) => {
  const t = useT();
  const { data: integrations } = useIntegrationList();
  const social: ReportIntegration[] = useMemo(
    () => (integrations || []).filter((i: any) => i.type === 'social'),
    [integrations]
  );

  const clients = useMemo(
    () => [
      ...uniqBy(
        social.filter((i) => i.customer).map((i) => i.customer!),
        'id'
      ),
      ...(social.some((i) => !i.customer)
        ? [{ id: NO_CLIENT, name: t('report_no_client', 'No client') }]
        : []),
    ],
    [social]
  );

  // starts on the client of the channel open behind the modal
  const [selectedClient, setClient] = useState<string>();
  const current = social.find((i) => i.id === props.integrationId);
  const client =
    selectedClient ||
    (current ? current.customer?.id || NO_CLIENT : clients[0]?.id);
  const [channel, setChannel] = useState('');
  const [days, setDays] = useState(props.days);
  const [generation, setGeneration] = useState(0);
  const runs = useRef(0);
  const generate = !!generation;

  const clientChannels = useMemo(
    () => social.filter((i) => (i.customer?.id || NO_CLIENT) === client),
    [social, client]
  );
  const channels = useMemo(
    () => clientChannels.filter((i) => !channel || i.id === channel),
    [clientChannels, channel]
  );

  const { data, isLoading, loaded } = useReportData(
    channels,
    days,
    generation,
    runs
  );

  const clientName = clients.find((c) => c.id === client)?.name || '';
  const notes: ReportNotes = {
    reconnect: t('report_reconnect', 'Reconnect the channel'),
    unsupported: t(
      'report_unsupported',
      'This network has no metrics for the period'
    ),
    empty: t('report_empty', 'No data available'),
    truncated: t('report_truncated', 'Showing the 100 most recent posts'),
    partial: t('report_partial', 'Some of the data could not be loaded'),
  };
  const fileName = reportFileName(
    clientName,
    dayjs().subtract(days, 'day').format('YYYY-MM-DD'),
    dayjs().format('YYYY-MM-DD')
  );

  const downloadCsv = () => {
    const csv = buildReportCsv(
      [
        t('report_channel', 'Channel'),
        t('report_network', 'Network'),
        t('report_post_date', 'Post date'),
        t('report_text', 'Text'),
        t('report_link', 'Link'),
        t('report_metric', 'Metric'),
        t('report_value', 'Value'),
        t('report_previous', 'Previous period'),
      ],
      notes,
      data!
    );
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const savePdf = () => {
    // the browser suggests the page title as the file name
    const title = document.title;
    document.title = fileName;
    window.addEventListener('afterprint', () => (document.title = title), {
      once: true,
    });
    window.print();
  };

  // any change of the choice needs the report to be generated again
  const change = (set: (value: string) => void) => (e: any) => {
    runs.current++;
    setGeneration(0);
    set(e.target.value);
  };

  return (
    <div className="flex flex-col gap-[12px] min-w-[360px] mobile:min-w-0">
      <Select
        label={t('report_client', 'Client')}
        name="client"
        disableForm={true}
        hideErrors={true}
        value={client || ''}
        onChange={change((value) => {
          setClient(value);
          setChannel('');
        })}
      >
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      <Select
        label={t('report_channel', 'Channel')}
        name="channel"
        disableForm={true}
        hideErrors={true}
        value={channel}
        onChange={change(setChannel)}
      >
        <option value="">{t('report_all', 'All')}</option>
        {clientChannels.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name} ({i.identifier})
          </option>
        ))}
      </Select>
      <Select
        label={t('report_period', 'Period')}
        name="period"
        disableForm={true}
        hideErrors={true}
        value={days}
        onChange={change((value) => setDays(+value))}
      >
        <option value={7}>{t('7_days', '7 Days')}</option>
        <option value={30}>{t('30_days', '30 Days')}</option>
        <option value={90}>{t('90_days', '90 Days')}</option>
      </Select>

      {!generate && (
        <Button
          className="rounded-[8px]"
          disabled={!channels.length}
          onClick={() => setGeneration(++runs.current)}
        >
          {t('report_generate', 'Generate report')}
        </Button>
      )}
      {generate && isLoading && (
        <div className="text-[14px] text-textItemBlur text-center">
          {t('report_progress', '{{loaded}} of {{total}} channels', {
            loaded,
            total: channels.length,
          })}
        </div>
      )}
      {generate && !isLoading && !!data && (
        <>
          <Button className="rounded-[8px]" onClick={downloadCsv}>
            {t('report_download_csv', 'Download CSV')}
          </Button>
          <Button className="rounded-[8px]" onClick={savePdf}>
            {t('report_save_pdf', 'Save as PDF')}
          </Button>
          <ReportPrint
            client={clientName}
            from={dayjs().subtract(days, 'day').format('YYYY-MM-DD')}
            to={dayjs().format('YYYY-MM-DD')}
            notes={notes}
            channels={data}
          />
        </>
      )}
    </div>
  );
};
