// The client report: how it is loaded and written. Kept out of the .tsx files
// so it can be tested.
export type ReportStatus = 'ok' | 'reconnect' | 'unsupported' | 'empty';

export type ReportWarning = 'truncated' | 'partial' | 'unsupported';

export interface ReportMetric {
  label: string;
  value: string; // as shown in the PDF
  number: number; // as written in the CSV
  previous?: string;
  previousNumber?: number;
  percent?: boolean;
}

export interface ReportPost {
  id: string;
  date: string;
  content: string;
  url: string;
  metrics: ReportMetric[];
}

export interface ReportChannel {
  name: string;
  network: string;
  status: ReportStatus;
  metrics: ReportMetric[];
  posts: ReportPost[];
  warnings: ReportWarning[];
}

export type ReportNotes = Record<
  Exclude<ReportStatus, 'ok'> | ReportWarning,
  string
>;

export interface ReportSource {
  id: string;
  name: string;
  identifier: string;
  disabled: boolean;
  refreshNeeded: boolean;
  inBetweenSteps: boolean;
  analyticsDays: number[];
}

// The same limits the posts endpoint has
const POSTS_PER_PAGE = 10;
const MAX_PAGES = 10;

// The same rule as metricTotal in analytics.metric.tsx, for the value the
// service sends
const metricTotal = (metric: any) => Number(metric.total) || 0;

// Loads the channels of the report one after the other, so the networks' rate
// limits are not hit by all of them at once
export const loadReport = async (options: {
  channels: ReportSource[];
  days: number;
  fetch: (path: string) => Promise<Response>;
  format: (value: number, metric: any) => string;
  isStale: () => boolean; // the choice changed or the window was closed
  onProgress: (loaded: number) => void;
}) => {
  const { channels, days, fetch, format, isStale, onProgress } = options;
  const report: ReportChannel[] = [];

  const toMetric = (metric: any, total: number): ReportMetric => ({
    label: metric.label,
    value: format(total, metric),
    number: metric.ratio ? total * 100 : total,
    percent: !!(metric.ratio || metric.average),
  });

  const add = (channel: ReportChannel) => {
    report.push(channel);
    onProgress(report.length);
  };

  for (const channel of channels) {
    const base = {
      name: channel.name,
      network: channel.identifier,
      metrics: [] as ReportMetric[],
      posts: [] as ReportPost[],
      warnings: [] as ReportWarning[],
    };

    if (channel.disabled || channel.refreshNeeded || channel.inBetweenSteps) {
      add({ ...base, status: 'reconnect' });
      continue;
    }

    // null is a failed request, the rest of the report goes on
    let failed = false;
    const loadList = async (path: string): Promise<any[] | null> => {
      try {
        const response = await fetch(path);
        const list = response.ok ? await response.json() : null;
        if (Array.isArray(list)) {
          return list;
        }
      } catch (err) {}
      failed = true;
      return null;
    };

    const supported = channel.analyticsDays.includes(days);
    if (supported) {
      if (isStale()) {
        return report;
      }
      const metrics = await loadList(`/analytics/${channel.id}?date=${days}`);
      base.metrics = (metrics || []).map((metric) => {
        const earlier = Number(metric.previous?.total) || 0;
        return {
          ...toMetric(metric, metricTotal(metric)),
          ...(metric.previous
            ? {
                previous: format(earlier, metric),
                previousNumber: metric.ratio ? earlier * 100 : earlier,
              }
            : {}),
        };
      });
    }

    // by id, a post published while loading moves the pages
    const posts = new Map<string, any>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (isStale()) {
        return report;
      }
      const list = await loadList(
        `/analytics/${channel.id}/posts?date=${days}&page=${page}`
      );
      for (const post of list || []) {
        posts.set(post.id, post);
      }
      if (!list || list.length < POSTS_PER_PAGE) {
        break;
      }
      if (page === MAX_PAGES) {
        base.warnings.push('truncated');
      }
    }

    base.posts = [...posts.values()].map((post) => ({
      id: post.id,
      date: new Date(post.publishDate).toLocaleDateString(),
      content: post.content,
      url: post.releaseURL || '',
      metrics: post.analytics
        .filter((metric: any) => metric.total !== '')
        .map((metric: any) => toMetric(metric, Number(metric.total) || 0)),
    }));

    const hasData = !!(base.metrics.length || base.posts.length);
    if (hasData && failed) {
      base.warnings.push('partial');
    }
    if (hasData && !supported) {
      base.warnings.push('unsupported');
    }

    if (isStale()) {
      return report;
    }
    add({
      ...base,
      status: hasData
        ? 'ok'
        : supported || failed
        ? 'empty'
        : 'unsupported',
    });
  }

  return report;
};

const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;

// Excel runs a cell starting like this as a formula. Only for texts, a
// negative value stays a number.
const text = (value: string) =>
  /^[=+\-@\t\r\n]/.test(value) ? `'${value}` : value;

export const buildReportCsv = (
  headers: string[],
  notes: ReportNotes,
  channels: ReportChannel[],
  locale?: string
) => {
  const lines: string[][] = [headers];
  // the reader's decimal separator and no thousands one, so Excel can add up
  const formatter = new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumFractionDigits: 2,
  });
  const write = (value: number | undefined, percent?: boolean) =>
    value === undefined ? '' : formatter.format(value) + (percent ? '%' : '');

  for (const channel of channels) {
    const line = (
      metric?: ReportMetric,
      post?: ReportPost,
      note?: string
    ) => [
      text(channel.name),
      text(channel.network),
      post?.date || '',
      text(post?.content || ''),
      text(post?.url || ''),
      note || text(metric?.label || ''),
      write(metric?.number, metric?.percent),
      write(metric?.previousNumber, metric?.percent),
    ];

    if (channel.status !== 'ok') {
      lines.push(line(undefined, undefined, notes[channel.status]));
      continue;
    }

    lines.push(
      ...channel.warnings.map((warning) =>
        line(undefined, undefined, notes[warning])
      )
    );

    lines.push(...channel.metrics.map((metric) => line(metric)));

    for (const post of channel.posts) {
      lines.push(
        ...(post.metrics.length
          ? post.metrics.map((metric) => line(metric, post))
          : [line(undefined, post)])
      );
    }
  }

  // ";" because Excel in Portuguese doesn't split columns on ","
  return '\uFEFF' + lines.map((l) => l.map(quote).join(';')).join('\n');
};

export const reportFileName = (client: string, from: string, to: string) => {
  const slug = client
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return ['relatorio', slug, from, to].filter((p) => p).join('-');
};
