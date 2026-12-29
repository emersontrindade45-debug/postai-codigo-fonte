import { describe, expect, it, vi } from 'vitest';
import {
  buildReportCsv,
  loadReport,
  ReportChannel,
  ReportPost,
  reportFileName,
} from './analytics.report';

const headers = [
  'Canal',
  'Rede',
  'Data do post',
  'Texto',
  'Link',
  'Métrica',
  'Valor',
  'Período anterior',
];

const notes = {
  reconnect: 'Reconecte o canal',
  unsupported: 'Sem métricas nesta rede para o período',
  empty: 'Sem dados disponíveis',
  truncated: 'Mostrando os 100 posts mais recentes',
  partial: 'Parte dos dados não carregou',
};

const channel = (value: Partial<ReportChannel> = {}): ReportChannel => ({
  name: 'Padaria',
  network: 'instagram',
  status: 'ok',
  metrics: [],
  posts: [],
  warnings: [],
  ...value,
});

const post = (value: Partial<ReportPost> = {}): ReportPost => ({
  id: 'p1',
  date: '01/12/2026',
  content: 'Pão quente',
  url: 'https://example.com/p1',
  metrics: [{ label: 'Likes', value: '3', number: 3 }],
  ...value,
});

describe('buildReportCsv', () => {
  it.each(['=1+1', '+55', '-x', '@a', '\tx', '\rx', '\nx'])(
    'neutralizes a text starting like a formula: %j',
    (content) => {
      const csv = buildReportCsv(headers, notes, [
        channel({ posts: [post({ content })] }),
      ]);

      expect(csv).toContain(`"'${content}"`);
    }
  );

  it('keeps a negative value as a number', () => {
    const csv = buildReportCsv(headers, notes, [
      channel({ metrics: [{ label: 'Followers', value: '-3', number: -3 }] }),
    ]);

    expect(csv).toContain('"-3"');
    expect(csv).not.toContain(`"'-3"`);
  });

  it('starts with a BOM, separates with ; and doubles quotes', () => {
    const csv = buildReportCsv(headers, notes, [
      channel({ name: 'A "B"', posts: [post()] }),
    ]);

    expect(csv.startsWith('\uFEFF"Canal";"Rede"')).toBe(true);
    expect(csv).toContain('"A ""B"""');
  });

  it('writes a line per channel metric and per post metric', () => {
    const csv = buildReportCsv(headers, notes, [
      channel({
        metrics: [
          { label: 'Reach', value: '10', number: 10, previousNumber: 8 },
        ],
        posts: [post()],
      }),
    ]);

    expect(csv.split('\n').slice(1)).toEqual([
      '"Padaria";"instagram";"";"";"";"Reach";"10";"8"',
      '"Padaria";"instagram";"01/12/2026";"Pão quente";"https://example.com/p1";"Likes";"3";""',
    ]);
  });

  it('keeps a post without metrics', () => {
    const csv = buildReportCsv(headers, notes, [
      channel({ posts: [post({ metrics: [] })] }),
    ]);

    expect(csv).toContain('"Pão quente";"https://example.com/p1";"";"";""');
  });

  it('notes a channel without data instead of writing zeros', () => {
    const csv = buildReportCsv(headers, notes, [
      channel({ status: 'reconnect' }),
    ]);

    expect(csv).toContain(`"${notes.reconnect}"`);
    expect(csv).not.toContain('"0"');
  });

  it('notes that only the most recent posts are shown', () => {
    const csv = buildReportCsv(headers, notes, [
      channel({ warnings: ['truncated'], posts: [post()] }),
    ]);

    expect(csv).toContain(`"${notes.truncated}"`);
  });
});

describe('numbers in the CSV', () => {
  const metrics = [
    { label: 'Reach', value: '1.234.567', number: 1234567 },
    { label: 'Rate', value: '12.50%', number: 12.5, percent: true },
  ];

  it.each([
    ['pt-BR', '"1234567"', '"12,5%"'],
    ['en-US', '"1234567"', '"12.5%"'],
  ])('are written for %s without thousands separators', (locale, a, b) => {
    const csv = buildReportCsv(headers, notes, [channel({ metrics })], locale);

    expect(csv).toContain(a);
    expect(csv).toContain(b);
  });
});

const source = (value: Record<string, any> = {}) => ({
  id: 'a',
  name: 'Padaria',
  identifier: 'instagram',
  disabled: false,
  refreshNeeded: false,
  inBetweenSteps: false,
  analyticsDays: [7, 30],
  ...value,
});

const apiPosts = (count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${from + i}`,
    publishDate: '2026-12-10T12:00:00Z',
    releaseURL: '',
    content: 'x',
    analytics: [{ label: 'Likes', total: '2' }],
  }));

// answers by path, a number is an error status
const server = (routes: Record<string, any>) =>
  vi.fn(async (path: string) => {
    const body = routes[path] ?? [];
    return {
      ok: typeof body !== 'number',
      json: async () => body,
    } as Response;
  });

const load = (
  fetch: any,
  options: Partial<Parameters<typeof loadReport>[0]> = {}
) =>
  loadReport({
    channels: [source()],
    days: 30,
    fetch,
    format: (value) => String(value),
    isStale: () => false,
    onProgress: () => {},
    ...options,
  });

const metric = { label: 'Reach', data: [], total: '10' };

describe('loadReport', () => {
  it('stops asking once the choice changed or the window closed', async () => {
    let stale = false;
    const fetch = vi.fn(async () => {
      stale = true;
      return { ok: true, json: async () => apiPosts(10) } as Response;
    });
    const onProgress = vi.fn();

    await load(fetch, {
      channels: [source(), source({ id: 'b' })],
      isStale: () => stale,
      onProgress,
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('warns when a later page of posts fails', async () => {
    const [report] = await load(
      server({
        '/analytics/a?date=30': [metric],
        '/analytics/a/posts?date=30&page=1': apiPosts(10),
        '/analytics/a/posts?date=30&page=2': 500,
      })
    );

    expect(report.posts).toHaveLength(10);
    expect(report.warnings).toEqual(['partial']);
  });

  it('warns when the totals fail', async () => {
    const [report] = await load(
      server({
        '/analytics/a?date=30': 500,
        '/analytics/a/posts?date=30&page=1': apiPosts(1),
      })
    );

    expect(report.warnings).toEqual(['partial']);
  });

  it('calls a failure missing data, not a network without metrics', async () => {
    const [report] = await load(
      server({ '/analytics/a/posts?date=90&page=1': 500 }),
      { days: 90 }
    );

    expect(report.status).toBe('empty');
  });

  it('keeps saying the period has no totals when there are posts', async () => {
    const [report] = await load(
      server({ '/analytics/a/posts?date=90&page=1': apiPosts(1) }),
      { days: 90 }
    );

    expect(report.status).toBe('ok');
    expect(report.warnings).toEqual(['unsupported']);
  });

  it('never repeats a post that moved between pages', async () => {
    const [report] = await load(
      server({
        '/analytics/a/posts?date=30&page=1': apiPosts(10),
        '/analytics/a/posts?date=30&page=2': apiPosts(3, 9),
      })
    );

    expect(report.posts).toHaveLength(12);
  });

  it('does not call a channel that needs reconnecting', async () => {
    const fetch = server({});

    const [report] = await load(fetch, {
      channels: [source({ refreshNeeded: true })],
    });

    expect(report.status).toBe('reconnect');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('reportFileName', () => {
  it('builds a safe file name', () => {
    expect(
      reportFileName('Padaria São João / 2', '2026-11-21', '2026-12-21')
    ).toBe('relatorio-padaria-sao-joao-2-2026-11-21-2026-12-21');
  });
});
