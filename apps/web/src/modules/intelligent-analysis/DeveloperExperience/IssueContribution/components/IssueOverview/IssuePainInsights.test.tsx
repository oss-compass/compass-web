import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IssuePainProgressOverview } from './IssuePainInsights';
import type { IssueOverviewV2PainSummary } from '../../types';

jest.mock(
  '../../../../UserJourney/OverviewDashboard/OverviewSummaryBlock',
  () => ({
    TrendChart: ({
      points,
      adaptiveAxes,
    }: {
      points: unknown[];
      adaptiveAxes?: boolean;
    }) => (
      <div data-testid="weekly-points" data-adaptive-axes={adaptiveAxes}>
        {JSON.stringify(points)}
      </div>
    ),
    TrendWindowPicker: () => null,
  })
);
jest.mock('./IssuePainDetailModal', () => ({
  __esModule: true,
  default: ({ query }: { query: Record<string, string> }) => (
    <div data-testid="detail-query">{JSON.stringify(query)}</div>
  ),
}));
jest.mock('./IssueTrendSparkline', () => () => null);

const summary: IssueOverviewV2PainSummary = {
  current: {
    weekStart: '2026-10-26',
    total: 14,
    counts: { pending: 6, inProgress: 3, resolved: 1, historical: 4 },
    closeRate: 10,
    priorities: [{ priority: 'P1', total: 1, counts: { resolved: 1 } }],
  },
  total: 102,
  counts: { resolved: 89, pending: 6, inProgress: 3, historical: 4 },
  closeRate: 90.8,
  priorities: [],
  repoOptions: [],
  stageOptions: [],
  periodsReady: true,
  periods: [
    {
      period: '2026-10-19_to_2026-10-25',
      total: 2,
      counts: { resolved: 1, pending: 1 },
      closeRate: 50,
      priorities: [{ priority: 'P1', total: 2, counts: {} }],
    },
    {
      period: '2026-10-26_to_2026-11-01',
      total: 100,
      counts: { pending: 100 },
      closeRate: 0,
      priorities: [{ priority: 'P1', total: 100, counts: {} }],
    },
  ],
};

it('uses latest report counts and scope for card and priority details', async () => {
  render(
    <IssuePainProgressOverview summary={summary} reportHref={() => '/report'} />
  );
  const cards = [
    ['本期痛点总数', '14', undefined],
    ['本期待处理', '6', 'pending'],
    ['本期进行中', '3', 'inProgress'],
    ['本期已闭环', '1', 'resolved'],
    ['历史感知痛点（需关注）', '4', 'historical'],
  ] as const;
  for (const [label, value, state] of cards) {
    expect(screen.getByText(label)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: value })[0]);
    const detail = await screen.findByTestId('detail-query');
    expect(JSON.parse(detail.textContent || '{}')).toEqual({
      currentOnly: true,
      state,
    });
  }
  expect(screen.queryByText('本期闭环率')).not.toBeInTheDocument();
  expect(screen.queryByText('已复测通过')).not.toBeInTheDocument();
  fireEvent.click(screen.getByTitle(/已闭环：1 个/));
  expect(screen.getByTestId('detail-query')).toHaveTextContent('"prio":"P1"');
  expect(screen.getByTestId('detail-query')).toHaveTextContent(
    '"currentOnly":true'
  );
});

it('displays backend weekly rates without dividing by next week or cumulative totals', () => {
  render(
    <IssuePainProgressOverview summary={summary} reportHref={() => '/report'} />
  );
  const points = JSON.parse(
    screen.getByTestId('weekly-points').textContent || '[]'
  );
  expect(points).toEqual([
    expect.objectContaining({
      weekStart: '2026-10-19',
      total: 2,
      p1: 2,
      closeRate: 50,
    }),
    expect.objectContaining({
      weekStart: '2026-10-26',
      total: 100,
      p1: 100,
      closeRate: 0,
    }),
  ]);
  expect(
    screen.queryByText(/当周闭环率按该周痛点截至周末/)
  ).not.toBeInTheDocument();
  expect(screen.getByTestId('weekly-points')).toHaveAttribute(
    'data-adaptive-axes',
    'true'
  );
});

it('does not display incomplete migration data as zero closure rates', () => {
  render(
    <IssuePainProgressOverview
      summary={{ ...summary, periodsReady: false }}
      reportHref={() => '/report'}
    />
  );
  expect(
    screen.getByText('周度统计准备中，完成后将自动更新')
  ).toBeInTheDocument();
  expect(screen.queryByTestId('weekly-points')).not.toBeInTheDocument();
  expect(screen.getByText('14')).toBeInTheDocument();
});
