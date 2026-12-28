import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { fetchCiRepoComparison } from '../../overviewApi';
import CiOverview from './index';

jest.mock('next/router', () => ({ useRouter: jest.fn(() => ({ query: {} })) }));
jest.mock('../../overviewApi', () => ({ fetchCiRepoComparison: jest.fn() }));
jest.mock('./CiScoreInsights', () => () => null);
jest.mock('./CiFrequentPainSection', () => () => null);
jest.mock('./CiPainProgress', () => () => null);

beforeAll(() => {
  Object.defineProperty(window, 'ResizeObserver', {
    configurable: true,
    value: jest.fn(() => ({ observe: jest.fn(), disconnect: jest.fn() })),
  });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: jest.fn(() => ({
      matches: false,
      addListener: jest.fn(),
      removeListener: jest.fn(),
    })),
  });
});

const repositoryResponse = { items: [], options: { repos: [], teams: [] } };
const comparison = fetchCiRepoComparison as jest.Mock;

beforeEach(() => {
  comparison.mockResolvedValue(repositoryResponse);
});

const renderOverview = (overview: React.ReactElement) => {
  const client = new QueryClient({
    defaultOptions: { queries: { cacheTime: 0 } },
  });
  return render(overview, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

const overviewWithScores = (
  scores: readonly (number | null)[],
  firstDay = 24
) => {
  const days = scores.map((_, index) => `2026-11-${firstDay + index}`);
  return (
    <CiOverview
      data={{
        runtime: { name: 'runtime', workflow: 'ci', days, boards: {} },
      }}
      journeys={{
        runtime: {
          projectName: 'runtime',
          workflow: 'ci',
          days,
          boards: Object.fromEntries(
            days.map((day, index) => [
              day,
              {
                scores: {
                  total: scores[index],
                  scoring_version: 'ci-experience-v2',
                },
              },
            ])
          ),
        },
      }}
      onRetryPain={jest.fn()}
    />
  );
};

it.each([
  [[87], false],
  [[null, 87], false],
  [[87, 87], true],
] as const)('renders the trend for %j', (scores, hasTrend) => {
  renderOverview(overviewWithScores(scores));
  expect(screen.getByText('87')).toBeVisible();
  const trend = screen.queryByRole('button', {
    name: '查看综合体验评分趋势',
  });
  if (hasTrend) {
    expect(trend).toBeVisible();
  } else {
    expect(trend).not.toBeInTheDocument();
  }
});

it('keeps an open trend in sync when the report dates change', async () => {
  const { rerender } = renderOverview(overviewWithScores([70, 75]));
  fireEvent.click(screen.getByRole('button', { name: '查看综合体验评分趋势' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText('最新 75分')).toBeInTheDocument();

  rerender(overviewWithScores([75, 92], 25));
  expect(dialog.getByText('最新 92分')).toBeInTheDocument();
  fireEvent.mouseEnter(dialog.getAllByTestId('trend-hover-zone')[1]);
  const tooltip = dialog.getByRole('tooltip');
  expect(tooltip).toHaveTextContent('2026-11-26');
  expect(tooltip).toHaveTextContent('92');
});

it('shows and links each repository’s latest week when the weeks differ', async () => {
  const week = { week_start: '2026-11-30', week_end: '2026-12-06' };
  const olderWeek = { week_start: '2026-11-23', week_end: '2026-11-29' };
  const router = useRouter as jest.Mock;
  router.mockReturnValue({ query: { expandAllTeams: 'true' } });
  comparison.mockResolvedValue({
    items: [
      { repo: 'runtime', teamName: '运行时', repoCategory: '未分类' },
      { repo: 'ge', teamName: '运行时', repoCategory: '未分类' },
    ],
    options: { repos: [], teams: [] },
  });
  try {
    renderOverview(
      <CiOverview
        reportWeeks={{ runtime: week, ge: olderWeek }}
        data={{
          runtime: {
            name: 'runtime',
            workflow: 'ci',
            days: [week.week_start],
            boards: {},
          },
          ge: {
            name: 'ge',
            workflow: 'ci',
            days: [olderWeek.week_start],
            boards: {},
          },
        }}
        journeys={{
          runtime: {
            projectName: 'runtime',
            workflow: 'ci',
            days: [olderWeek.week_start, week.week_start],
            boards: {
              [olderWeek.week_start]: {
                scores: { total: 91, scoring_version: 'ci-experience-v2' },
              },
              [week.week_start]: {
                scores: { total: 87, scoring_version: 'ci-experience-v2' },
              },
            },
          },
          ge: {
            projectName: 'ge',
            workflow: 'ci',
            days: [olderWeek.week_start],
            boards: {
              [olderWeek.week_start]: {
                scores: { total: 75, scoring_version: 'ci-experience-v2' },
              },
            },
          },
        }}
        onRetryPain={jest.fn()}
      />
    );

    expect(
      screen.getAllByRole('button', { name: /^查看.*趋势$/ })
    ).toHaveLength(4);
    expect(screen.queryByText('按各仓库最新周报统计')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '展开运行时' }));
    const report = screen.getByRole('link', {
      name: '2026-11-30 至 2026-12-06',
    });
    const params = new URL(report.getAttribute('href')!, location.href)
      .searchParams;
    expect(params.get('repo')).toBe('runtime');
    expect(params.get('week')).toBe(week.week_start);
    expect(params.has('day')).toBe(false);
    const olderReport = screen.getByRole('link', {
      name: '2026-11-23 至 2026-11-29',
    });
    expect(olderReport).toHaveAttribute(
      'href',
      expect.stringContaining('repo=ge&week=2026-11-23')
    );
    expect(fetchCiRepoComparison).toHaveBeenCalledWith(
      { repo: '', team: '', keyword: '', period: 'week' },
      expect.anything()
    );
  } finally {
    router.mockReturnValue({ query: {} });
  }
});

it('shows the current scoring document in a collapsed QA section at the bottom of the overview', () => {
  const days = ['2026-11-23', '2026-11-24'];
  renderOverview(
    <CiOverview
      data={{
        runtime: { name: 'runtime', workflow: 'ci', days, boards: {} },
      }}
      journeys={{
        runtime: {
          projectName: 'runtime',
          workflow: 'ci',
          days,
          boards: {
            [days[0]]: {
              scores: { total: 75, caliber: 'score-v0.9.0-20261123' },
            },
            [days[1]]: {
              scores: { total: 80, scoring_version: 'ci-experience-v1' },
            },
          },
        },
      }}
      onRetryPain={jest.fn()}
    />
  );

  const qa = within(screen.getByRole('region', { name: 'QA' }));
  expect(screen.queryByText('业务侧评分')).not.toBeInTheDocument();
  expect(screen.queryByText('80')).not.toBeInTheDocument();
  const question = qa.getByRole('button', {
    name: /综合体验评分如何计算/,
  });
  const headings = screen.getAllByRole('heading', { level: 4 });
  expect(headings[headings.length - 1]).toHaveTextContent('QA');
  expect(question).toHaveAttribute('aria-expanded', 'false');
  expect(
    screen.queryByText('社区工程体验报告得分说明')
  ).not.toBeInTheDocument();

  fireEvent.keyDown(question, { key: 'Enter' });
  expect(question).toHaveAttribute('aria-expanded', 'true');
  expect(qa.getByText('CI 综合体验评分 v2')).toBeVisible();
  expect(qa.getByRole('columnheader', { name: '分数区间' })).toBeVisible();
  expect(qa.getByText(/综合分 = 四舍五入/)).toBeVisible();

  fireEvent.click(question);
  expect(question).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(screen.getByRole('button', { name: '查看综合体验评分规则' }));
  const dialog = within(
    screen.getByRole('dialog', { name: '综合体验评分规则' })
  );
  expect(
    dialog.queryByText('社区工程体验报告得分说明')
  ).not.toBeInTheDocument();
  expect(dialog.queryByText('CI 综合体验评分 v2')).not.toBeInTheDocument();
  expect(
    dialog.getByRole('columnheader', { name: '指标描述' })
  ).toBeInTheDocument();
  expect(
    dialog.getByRole('columnheader', { name: '计算方式' })
  ).toBeInTheDocument();
  expect(dialog.getAllByRole('rowheader')).toHaveLength(11);
  expect(dialog.getByText(/此前最多 28 个观测日/)).toBeInTheDocument();
  expect(
    dialog.getByText(/总览取各仓最新完整日报的 v2 有效分数/)
  ).toBeInTheDocument();
});
