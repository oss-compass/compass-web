import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import IssueRepoProgressSection from './IssueRepoProgressSection';
import { fetchIssueReportData, fetchIssueOverviewRepos } from '../../data';
import type { IssueOverviewRepo } from '../../types';

jest.mock('../../data', () => ({
  fetchIssueOverviewTeams: async () => ({
    items: [
      {
        name: '通信',
        repoCount: 2,
        score: 85,
        painPending: 1,
        painInProgress: 0,
        painResolved: 0,
      },
    ],
  }),
  fetchIssueOverviewRepos: jest.fn(),
  fetchIssueOverviewTrends: async () => ({ periods: [], repos: {} }),
  fetchIssueReportData: jest.fn(),
}));

const originalMatchMedia = window.matchMedia;
beforeAll(() => {
  window.matchMedia = jest.fn().mockReturnValue({
    matches: false,
    addListener: jest.fn(),
    removeListener: jest.fn(),
  });
});
afterAll(() => {
  window.matchMedia = originalMatchMedia;
});

const repos = ['demo', 'empty'].map(
  (name, index) =>
    ({
      community: 'cann/' + name,
      repoShort: name,
      teamName: '通信',
      period: index ? '2026-12-06' : '2026-12-13',
      nTotal: 1,
      reportIssueCount: index ? 0 : 2,
      painTotal: 1,
      painPending: 1,
      painInProgress: 0,
      painResolved: 0,
      idxTotal: 85,
      idxTrend: [],
    } as IssueOverviewRepo)
);

beforeEach(() => {
  jest.clearAllMocks();
  (fetchIssueOverviewRepos as jest.Mock).mockResolvedValue({
    items: repos,
    total: 2,
  });
  (fetchIssueReportData as jest.Mock).mockImplementation(
    async ({ community, period }) => ({
      report: {
        community,
        period,
        data: {
          report_context: {
            stages: [{ id: 'I0', name: '创建' }],
            top_pains: [],
            issue_score_rows:
              community === 'cann/empty'
                ? []
                : ['1', '2'].map((number) => ({
                    number,
                    title: '报告样本 ' + number,
                    state: 'open',
                    overall: 80,
                    pain_stages: number === '1' ? 'I0' : '—',
                    stage_details: [],
                  })),
          },
        },
      },
    })
  );
});

const renderComparison = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, cacheTime: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <IssueRepoProgressSection
        org="cann"
        latestRepos={repos}
        repoManagementHref="/repos"
        reportHref={() => '/report'}
        onOpenScoreTrend={jest.fn()}
        onOpenAggregateScoreTrend={jest.fn()}
      />
    </QueryClientProvider>
  );
};

it('loads the selected team report on demand and includes non-pain Issues', async () => {
  renderComparison();
  const count = await screen.findByTitle('查看 通信 涉及的全部 Issue');
  expect(count).toHaveTextContent('2');
  expect(fetchIssueReportData).not.toHaveBeenCalled();
  fireEvent.click(count);
  const dialog = within(await screen.findByRole('dialog'));
  expect(await dialog.findByText('报告样本 2')).toBeInTheDocument();
  expect(dialog.queryByText('全部 Issue 总览')).not.toBeInTheDocument();
  expect(dialog.getByText('报告样本 1')).toBeInTheDocument();
  expect(dialog.getAllByText('综合分').length).toBeGreaterThan(0);
  expect(dialog.getByText('导出')).toBeInTheDocument();
  expect(fetchIssueReportData).toHaveBeenCalledTimes(1);
  fireEvent.mouseDown(dialog.getByRole('combobox'));
  fireEvent.click(await screen.findByText(/cann\/empty · 2026-12-06/));
  expect(
    await dialog.findByText('当前报告暂无 Issue 得分数据')
  ).toBeInTheDocument();
  expect(dialog.queryByText('报告样本 1')).not.toBeInTheDocument();
});

it('opens the exact current report from the repository view', async () => {
  renderComparison();
  fireEvent.click(
    screen.getByText('仓库', { selector: '.ant-segmented-item-label' })
  );
  const count = await screen.findByTitle('查看 demo 涉及的全部 Issue');
  expect(screen.getAllByText('痛点处理进展').length).toBeGreaterThan(0);
  expect(screen.queryByText('问题数')).not.toBeInTheDocument();
  expect(screen.queryByText('闭环率')).not.toBeInTheDocument();
  fireEvent.click(count);
  expect(await screen.findByText('报告样本 2')).toBeInTheDocument();
  expect(fetchIssueReportData).toHaveBeenCalledWith(
    { org: 'cann', community: 'cann/demo', period: '2026-12-13' },
    expect.anything()
  );
});
