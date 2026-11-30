import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import OverviewScoreInsights, {
  type OverviewScoreCardRepo,
} from './OverviewScoreInsights';
import { OVERVIEW_SCORE_BANDS } from './scoreVisuals';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation(() => ({
      matches: false,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  });
});
const repo = (id: string, score: number): OverviewScoreCardRepo => ({
  id,
  name: id,
  team: '接口团队',
  reportUrl: `/ci?repo=${id}`,
  latestScore: score,
  scoreHistory: [{ date: '2026-11-03', score }],
  stageScores: [{ key: 'source-metric', label: '后端指标', score }],
});

it('keeps ranking scores visible and only charts histories with two valid scores', () => {
  const single = repo('single', 87);
  const flat = repo('flat', 90);
  render(
    <OverviewScoreInsights
      repos={[
        single,
        {
          ...flat,
          scoreHistory: [
            { date: '2026-11-02', score: 90 },
            ...flat.scoreHistory,
          ],
        },
      ]}
      overallScore={89}
    />
  );
  expect(screen.getAllByRole('link', { name: '87' })).toHaveLength(2);
  expect(
    screen.queryByRole('img', { name: 'single 近期评分趋势' })
  ).not.toBeInTheDocument();
  expect(
    screen.getAllByRole('img', { name: 'flat 近期评分趋势' })
  ).toHaveLength(2);
});

it('shares the distribution, top and bottom cards, sorts real scores and retains zero', () => {
  render(
    <OverviewScoreInsights
      repos={[repo('zero', 0), repo('high', 95), repo('middle', 70)]}
      overallScore={55}
      scoreBands={OVERVIEW_SCORE_BANDS}
    />
  );
  expect(
    screen.getByRole('heading', { name: '综合体验评分分布' })
  ).toBeInTheDocument();
  const top = screen.getByRole('region', {
    name: '综合体验评分 TOP5 仓库',
  });
  const bottom = screen.getByRole('region', {
    name: '综合体验评分 BOTTOM5 仓库',
  });
  expect(within(top).getAllByRole('link')[0]).toHaveTextContent('high');
  expect(within(bottom).getAllByRole('link')[0]).toHaveTextContent('zero');
  fireEvent.click(screen.getByTitle('全部责任团队仓库 · 0–59：1 个仓库'));
  expect(
    within(screen.getByRole('dialog')).getByRole('link', { name: 'zero' })
  ).toHaveAttribute('href', '/ci?repo=zero');
});

it('uses the same scores for stage distribution and the highest and lowest three stages', () => {
  const scoredRepo = repo('runtime', 80);
  scoredRepo.reportUrl = '/ci?repo=runtime&day=2026-11-03';
  scoredRepo.stageScores = [
    { key: 'setup', label: '环境准备', score: 75 },
    { key: 'build', label: '编译', score: 0, groupOrder: 3 },
    { key: 'lint', label: '静态检查', score: 95 },
    { key: 'test', label: '测试', score: 40 },
    { key: 'missing', label: '未评分阶段', score: null },
  ];
  render(
    <OverviewScoreInsights
      repos={[scoredRepo]}
      overallScore={80}
      itemLabel="阶段"
      scoreBands={OVERVIEW_SCORE_BANDS}
    />
  );
  const distribution = screen.getByRole('region', { name: '综合体验评分分布' });
  fireEvent.click(within(distribution).getByRole('tab', { name: '阶段' }));
  expect(
    within(distribution).queryByText('未评分阶段')
  ).not.toBeInTheDocument();
  const top = within(
    screen.getByRole('region', { name: '综合体验评分 TOP5 仓库' })
  );
  const bottom = within(
    screen.getByRole('region', { name: '综合体验评分 BOTTOM5 仓库' })
  );
  const stageNames = /^(环境准备|编译|静态检查|测试|未评分阶段)$/;
  expect(top.getByText('得分最高的 3 个阶段')).toBeVisible();
  expect(bottom.getByText('得分最低的 3 个阶段')).toBeVisible();
  expect(top.getAllByText(stageNames).map((node) => node.textContent)).toEqual([
    '静态检查',
    '环境准备',
    '测试',
  ]);
  expect(
    bottom.getAllByText(stageNames).map((node) => node.textContent)
  ).toEqual(['编译', '测试', '环境准备']);
  expect(bottom.getByText('0.0')).toBeVisible();
  fireEvent.click(within(distribution).getByTitle('编译 · 0–59：1 个仓库'));
  const dialog = within(screen.getByRole('dialog'));
  expect(
    dialog.getByRole('columnheader', { name: '阶段分' })
  ).toBeInTheDocument();
  expect(dialog.getByRole('link', { name: 'runtime' })).toHaveAttribute(
    'href',
    '/ci?repo=runtime&day=2026-11-03'
  );
});

it.each(['TOP5', 'BOTTOM5'])('opens all stage scores from %s', (ranking) => {
  const scoredRepo = repo('runtime', 80);
  scoredRepo.stageScores = [
    { key: 'lint', label: '静态检查', score: 95 },
    { key: 'setup', label: '环境准备', score: 75 },
    { key: 'test', label: '测试', score: 40 },
    { key: 'build', label: '编译', score: 0 },
  ];
  render(
    <OverviewScoreInsights
      repos={[scoredRepo]}
      overallScore={80}
      itemLabel="阶段"
    />
  );
  const card = within(
    screen.getByRole('region', { name: `综合体验评分 ${ranking} 仓库` })
  );
  fireEvent.click(
    card.getByRole('button', { name: '查看 runtime 全部阶段得分' })
  );
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('runtime · 全部阶段得分')).toBeInTheDocument();
  expect(
    dialog.getByRole('columnheader', { name: '阶段' })
  ).toBeInTheDocument();
  expect(dialog.getByText('静态检查')).toBeInTheDocument();
  expect(dialog.getByText('0.0')).toBeInTheDocument();
});

it('opens backend metric scores from rankings without generating placeholder metrics', () => {
  render(
    <OverviewScoreInsights
      repos={[repo('actual', 85)]}
      overallScore={85}
      scoreBands={OVERVIEW_SCORE_BANDS}
    />
  );
  fireEvent.click(
    screen.getAllByRole('button', { name: '查看 actual 全部指标得分' })[0]
  );
  expect(
    within(screen.getByRole('dialog')).getByText('后端指标')
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('dialog')).getByText('85.0')
  ).toBeInTheDocument();
});

it('shows a question-mark icon that opens the metric description', async () => {
  const scoredRepo = repo('actual', 85);
  const description = '已结束的流水线中，总耗时不超过 30 分钟的比例。';
  scoredRepo.stageScores[0].description = description;
  render(<OverviewScoreInsights repos={[scoredRepo]} overallScore={85} />);
  const distribution = within(
    screen.getByRole('region', { name: '综合体验评分分布' })
  );
  fireEvent.click(distribution.getByRole('tab', { name: '指标', exact: true }));
  const icon = distribution.getByRole('img', { name: 'question-circle' });
  fireEvent.mouseEnter(icon);
  await waitFor(() => expect(screen.getByText(description)).toBeVisible());
});

it('groups metrics by their source dimension, orders group scores and keeps equal labels separate', () => {
  const first = repo('first', 85);
  const second = repo('second', 75);
  first.stageScores = [
    {
      key: 'cost:same',
      label: '同名指标',
      score: 80,
      groupKey: 'cost',
      groupLabel: '成本',
      groupOrder: 3,
    },
    {
      key: 'stability:zero',
      label: '零分指标',
      score: 0,
      groupKey: 'stability',
      groupLabel: '稳定性',
      groupOrder: 0,
    },
    {
      key: 'stability:same',
      label: '同名指标',
      score: 95,
      groupKey: 'stability',
      groupLabel: '稳定性',
      groupOrder: 0,
    },
    {
      key: 'efficiency:missing',
      label: '未评分指标',
      score: null,
      groupKey: 'efficiency',
      groupLabel: '效率',
      groupOrder: 1,
    },
  ];
  second.stageScores = first.stageScores.map((metric) => ({
    ...metric,
    score: metric.groupKey === 'cost' ? 100 : null,
  }));
  render(
    <OverviewScoreInsights
      repos={[first, second]}
      overallScore={80}
      scoreBands={OVERVIEW_SCORE_BANDS}
    />
  );
  fireEvent.click(screen.getByRole('tab', { name: '指标', exact: true }));
  const distribution = screen.getByRole('region', { name: '综合体验评分分布' });
  expect(
    within(distribution)
      .getAllByRole('heading', { level: 4 })
      .map((node) => node.textContent)
  ).toEqual(['稳定性', '成本']);
  expect(
    within(distribution)
      .getAllByText(/^(同名指标|零分指标)$/)
      .map((node) => node.textContent)
  ).toEqual(['同名指标', '零分指标', '同名指标']);
  expect(
    within(distribution).queryByText('未评分指标')
  ).not.toBeInTheDocument();
  fireEvent.click(
    within(distribution).getByTitle('稳定性 · 同名指标 · 90–100：1 个仓库')
  );
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('link', { name: 'first' })).toBeInTheDocument();
  expect(
    dialog.queryByRole('link', { name: 'second' })
  ).not.toBeInTheDocument();
  expect(dialog.getByText('稳定性 · 同名指标 · 90–100')).toBeInTheDocument();
});
