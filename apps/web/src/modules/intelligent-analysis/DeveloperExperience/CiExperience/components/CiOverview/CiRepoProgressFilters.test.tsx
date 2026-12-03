import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { compassApiFetch } from '../../../../UserJourney/rawData/apiClient';
import CiRepoProgressSection from './CiRepoProgressSection';
import type { CiRepoSummary } from './communityMetrics';

jest.setTimeout(30000);

jest.mock('../../../../UserJourney/rawData/apiClient', () => ({
  compassApiFetch: jest.fn(),
}));

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: jest.fn().mockImplementation(() => ({
      matches: false,
      addListener: jest.fn(),
      removeListener: jest.fn(),
    })),
  });
});

const rows = [
  { repo: 'opsmath', slug: 'ops-math', teamName: '算子', repoCategory: '数学' },
  {
    repo: 'runtime',
    slug: 'runtime',
    teamName: '运行时',
    repoCategory: '其他',
  },
];

const repos: CiRepoSummary[] = rows.map(({ repo, slug }) => ({
  repo,
  slug,
  workflow: 'ci',
  days: [],
  latestDay: '',
  scoreOverall: 80,
  scoreHistory: [],
  stageScores: [],
  scoreMetrics: [],
}));

it('requests the server for active filters and shares its results across both table views', async () => {
  const options = {
    repos: rows.map(({ repo, slug }) => ({ value: repo, label: slug })),
    teams: ['算子', '运行时'],
  };
  const requests: URLSearchParams[] = [];
  (compassApiFetch as jest.Mock).mockImplementation(async (url: string) => {
    const params = new URL(url, 'https://example.test').searchParams;
    requests.push(params);
    return {
      options,
      items: rows.filter(
        (row) =>
          !params.has('keyword') &&
          (!params.has('team') || params.get('team') === row.teamName) &&
          (!params.has('repo') || params.get('repo') === row.repo)
      ),
    };
  });
  const client = new QueryClient();
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <CiRepoProgressSection
        org="cann"
        repos={repos}
        issues={[]}
        trackingReady
        reportHref={() => '/report'}
      />
    </QueryClientProvider>
  );
  try {
    expect(screen.getByRole('link', { name: '仓库管理' })).toHaveAttribute(
      'href',
      '/intelligent-analysis/cann/experience/ci-experience/repo-management'
    );
    expect(
      await screen.findByRole('button', { name: '展开运行时' })
    ).toBeInTheDocument();
    const toolbar = within(screen.getByRole('group', { name: '搜索工具栏' }));
    expect(
      toolbar.queryByRole('combobox', { name: '筛选仓库分类' })
    ).not.toBeInTheDocument();
    expect(
      toolbar.getByRole('combobox', { name: '筛选仓库' })
    ).toBeInTheDocument();
    fireEvent.mouseDown(toolbar.getByRole('combobox', { name: '筛选团队' }));
    fireEvent.click(
      await toolbar.findByText('算子', {
        selector: '.ant-select-item-option-content',
      })
    );
    await waitFor(() =>
      expect(requests.some((params) => params.get('team') === '算子')).toBe(
        true
      )
    );
    expect(
      screen.queryByRole('button', { name: '展开运行时' })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: '仓库' }));
    expect(
      await screen.findByRole('cell', { name: 'ops-math' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('cell', { name: 'runtime' })
    ).not.toBeInTheDocument();
    fireEvent.mouseDown(toolbar.getByRole('combobox', { name: '筛选仓库' }));
    fireEvent.click(
      await toolbar.findByText('ops-math', {
        selector: '.ant-select-item-option-content',
      })
    );
    fireEvent.change(toolbar.getByRole('textbox', { name: '搜索仓库或团队' }), {
      target: { value: ' 无匹配仓库 ' },
    });
    await waitFor(() =>
      expect(
        requests.some(
          (params) =>
            params.get('team') === '算子' &&
            params.get('repo') === 'opsmath' &&
            params.get('keyword') === '无匹配仓库'
        )
      ).toBe(true)
    );
    expect(await screen.findByText('暂无匹配仓库')).toBeInTheDocument();
    expect(requests.every((params) => !params.has('category'))).toBe(true);
  } finally {
    unmount();
    client.clear();
  }
});
