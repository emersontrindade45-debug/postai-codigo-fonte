'use client';

import { FC } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  ReportChannel,
  ReportNotes,
} from '@gitroom/frontend/components/platform-analytics/analytics.report';

const cell = 'border-b border-black/20 py-[4px] pe-[8px] text-start align-top';

// The report as the browser prints it to a PDF. It sits next to the app on the
// body and is the only thing printed (see .report-print in global.scss).
export const ReportPrint: FC<{
  client: string;
  from: string;
  to: string;
  notes: ReportNotes;
  channels: ReportChannel[];
}> = ({ client, from, to, notes, channels }) => {
  const t = useT();

  return createPortal(
    <div className="report-print text-[12px]">
      <h1 className="text-[22px] font-[600]">{client}</h1>
      <div>
        {from} - {to}
      </div>
      <div className="mb-[16px]">
        {t('report_generated_on', 'Generated on {{date}}', {
          date: new Date().toLocaleDateString(),
          // React escapes it already, the slashes would show as &#x2F;
          interpolation: { escapeValue: false },
        })}
      </div>

      {channels.map((channel, index) => (
        <section key={index} className="mb-[24px]">
          <h2 className="text-[16px] font-[600] break-after-avoid">
            {channel.name} ({channel.network})
          </h2>
          {channel.status !== 'ok' ? (
            <div>{notes[channel.status]}</div>
          ) : (
            <>
              {channel.warnings.map((warning) => (
                <div key={warning}>{notes[warning]}</div>
              ))}

              {!!channel.metrics.length && (
                <table className="w-full mt-[8px]">
                  <thead>
                    <tr>
                      <th className={cell}>{t('report_metric', 'Metric')}</th>
                      <th className={cell}>{t('report_value', 'Value')}</th>
                      <th className={cell}>
                        {t('report_previous', 'Previous period')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {channel.metrics.map((metric) => (
                      <tr key={metric.label} className="break-inside-avoid">
                        <td className={cell}>{metric.label}</td>
                        <td className={cell}>{metric.value}</td>
                        <td className={cell}>{metric.previous || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {!!channel.posts.length && (
                <table className="w-full mt-[12px]">
                  <thead>
                    <tr>
                      <th className={cell}>
                        {t('report_post_date', 'Post date')}
                      </th>
                      <th className={cell}>{t('report_text', 'Text')}</th>
                      <th className={cell}>{t('report_metric', 'Metric')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {channel.posts.map((post) => (
                      <tr key={post.id} className="break-inside-avoid">
                        <td className={cell}>{post.date}</td>
                        <td className={`${cell} break-all`}>
                          <div className="break-normal">{post.content}</div>
                          {!!post.url && <a href={post.url}>{post.url}</a>}
                        </td>
                        <td className={cell}>
                          {post.metrics.map((metric) => (
                            <div key={metric.label}>
                              {metric.label}: {metric.value}
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </section>
      ))}
    </div>,
    document.body
  );
};
