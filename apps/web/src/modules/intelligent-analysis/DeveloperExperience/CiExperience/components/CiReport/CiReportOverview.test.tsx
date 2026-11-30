import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import CiReportOverview from './CiReportOverview';
import type { CiJourney, CiProblem } from '../../types';
import type { CiReportContext, CiStageScoring } from '../../reportContext';

const mockShowAllProblems = jest.fn();
jest.mock('../PainTracking', () => ({
  useCiPainListNavigation: () => mockShowAllProblems,
}));

const day = '2026-11-03';
const journey: CiJourney = {
  projectName: '后端仓库',
  workflow: 'backend-workflow',
  days: [day],
  boards: {
    [day]: {
      day,
      date: day,
      note: '',
      stages: [],
      scores: {
        caliber: 'backend-version',
        total: 0,
        grade: null,
        low_confidence: true,
        note: '后端提供的样本不足说明',
        dims: {
          stability: { score: 0, metrics: {} },
          efficiency: { score: null, metrics: {} },
          interaction: { score: 70, metrics: {} },
          cost: { score: 80, metrics: {} },
        },
      },
    },
  },
};
const stageScoring: CiStageScoring = {
  state: 'evaluated',
  score: 87,
  reason: null,
  band: [80, 94],
  pain_count: 1,
  excluded_pain_count: 0,
  metrics: [
    { metric_id: 'stage_duration', label: '阶段耗时中位数', score: 50 },
  ],
  metric_count: 1,
  metric_average: 50,
};

const context: CiReportContext = {
  day,
  repo: 'runtime',
  name: journey.projectName,
  workflow: journey.workflow,
  caliber: 'backend-version',
  dict_version: null,
  uploaded_at: null,
  generated_at: null,
  score_note: null,
  low_confidence: null,
  score_dimensions: [
    { key: 'stability', score: 70, metrics: [] },
    { key: 'cost', score: 95, metrics: [] },
  ],
  findings: [],
  metrics: [],
  taxonomy: [],
  problem_count: 1,
  taxonomy_note: '',
  rules: null,
  scoring: {
    version: 'ci-experience-v1',
    total: 87,
    grade: 'B',
    stage_count: 1,
    stages: {
      编译: stageScoring,
      真机验证: {
        ...stageScoring,
        state: 'not_evaluated',
        score: null,
        metrics: [],
        metric_count: 0,
        metric_average: null,
      },
    },
    revision: 1,
    calculated_at: day,
  },
};

it('uses the published score and keeps the grade out of the score card', () => {
  render(
    <CiReportOverview
      journey={journey}
      context={context}
      day={day}
      problems={[]}
    />
  );
  const overview = screen.getByRole('region', { name: '报告概览' });
  const scoreButton = within(overview).getByRole('button', {
    name: '综合体验评分，87分，查看评分说明',
  });
  expect(scoreButton).toHaveTextContent(/87\s*\/ 100/);
  expect(within(overview).queryByText('B 级')).not.toBeInTheDocument();
  expect(overview).not.toHaveTextContent(/稳定性|效率|交互体验|成本/);

  fireEvent.click(scoreButton);
  const details = screen.getByRole('region', { name: '综合评分详情' });
  expect(details).toHaveTextContent('编译 · 87 分');
  expect(details).toHaveTextContent('真机验证 · 未评估');
  expect(details).not.toHaveTextContent(/四维|稳定性|成本/);
  fireEvent.click(
    within(details).getByRole('button', { name: '收起评分详情' })
  );
  expect(
    screen.queryByRole('region', { name: '综合评分详情' })
  ).not.toBeInTheDocument();
});

it('shows the two report rates and their definitions on hover', async () => {
  render(
    <CiReportOverview
      journey={journey}
      day={day}
      problems={[]}
      metricBoard={{
        dims: [],
        metrics: {
          stability: [
            {
              label: 'Action 平台失败率',
              cur: { v: '4.3%' },
              base: { v: '2.6%' },
              seg: '跨段',
            },
          ],
          efficiency: [
            {
              label: '整体流水线按时完成率(≤30 min)',
              cur: { v: '94.1%(95/101)' },
              base: { v: '—' },
              seg: '全程',
            },
          ],
          interaction: [],
          cost: [],
        },
      }}
    />
  );
  const cards = [
    {
      name: '平台失败率',
      value: '4.3%',
      description: /流水线失败中因平台侧故障导致失败的比例/,
      calculation: /平台侧故障导致的失败次数 ÷ 已经判定失败原因的失败次数/,
    },
    {
      name: '整体按时完成率',
      value: '94.1%',
      description: /整条流水线在 30 分钟内完成的比例/,
      calculation: /耗时 ≤ 30 分钟的流水线次数 ÷ 当天跑完的流水线次数/,
    },
  ];
  expect(screen.queryByText('流水线挂死数')).not.toBeInTheDocument();
  expect(screen.queryByText('PR 转绿时长')).not.toBeInTheDocument();
  expect(screen.queryByText('无效机时占比')).not.toBeInTheDocument();
  for (const { name, value, description, calculation } of cards) {
    const card = screen.getByRole('group', { name });
    expect(within(card).getByText(value)).toBeVisible();
    fireEvent.mouseEnter(card);
    await waitFor(() => expect(screen.getByText(description)).toBeVisible());
    expect(screen.getByText(calculation)).toBeVisible();
    fireEvent.mouseLeave(card);
  }
});

it('keeps a zero report rate and does not use a stage failure rate for the platform rate', () => {
  render(
    <CiReportOverview
      journey={journey}
      day={day}
      problems={[]}
      context={{
        ...context,
        metrics: [
          {
            dimension: '稳定性',
            label: '段失败率（全车道）',
            value: { v: '3.2%' },
            score: null,
            weight: null,
          },
          {
            dimension: '效率',
            label: '整体按时完成率',
            value: { v: '0.0%' },
            score: null,
            weight: null,
          },
        ],
      }}
    />
  );
  expect(
    within(screen.getByRole('group', { name: '平台失败率' })).getByText('—')
  ).toBeVisible();
  expect(
    within(screen.getByRole('group', { name: '整体按时完成率' })).getByText(
      '0.0%'
    )
  ).toBeVisible();
});

it('deduplicates report pains, shows priorities and opens the full list', async () => {
  const problem: CiProblem = {
    kb: '后端问题',
    title: '真实执行失败',
    pri: 'P0',
    dim: '稳定性',
    dimkey: 'stability',
    cls: '待确认',
    mech: '失败',
    owner: '待确认',
    stages: {},
    impact: { runs: 2, prs: 1 },
    runs: [],
    root: { status: 'pending' },
  };
  render(
    <CiReportOverview
      journey={journey}
      day={day}
      problems={[
        problem,
        problem,
        { ...problem, seg: null, kb: '跨段痛点', pri: 'P1' },
      ]}
    />
  );
  const pains = screen.getByRole('button', { name: '本报告痛点总数：2' });
  expect(within(pains).getByText('P0 完全阻塞 · 1')).toBeVisible();
  expect(within(pains).getByText('P1 关键卡点 · 1')).toBeVisible();
  fireEvent.focus(pains);
  await waitFor(() =>
    expect(screen.getByText(/按维度、问题键和标题去重/)).toBeVisible()
  );
  fireEvent.click(pains);
  expect(mockShowAllProblems).toHaveBeenCalledTimes(1);
});

it('preserves a historical zero score and distinguishes an unscored report', () => {
  const { rerender } = render(
    <CiReportOverview journey={journey} day={day} problems={[]} />
  );
  expect(
    screen.getByRole('button', { name: /综合体验评分，0分/ })
  ).toBeVisible();
  rerender(
    <CiReportOverview
      journey={journey}
      context={{
        ...context,
        scoring: {
          ...context.scoring!,
          total: null,
          grade: null,
          stage_count: 0,
        },
      }}
      day={day}
      problems={[]}
    />
  );
  expect(
    screen.getByRole('button', { name: /综合体验评分，未评估/ })
  ).toBeVisible();
  expect(screen.queryByText('/ 100')).not.toBeInTheDocument();
});

it('opens the CI scoring rules independently of the report details', () => {
  render(
    <CiReportOverview
      journey={journey}
      context={context}
      day={day}
      problems={[]}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: '查看综合体验评分规则' }));
  const dialog = screen.getByRole('dialog', { name: '综合体验评分规则' });
  expect(within(dialog).getByText('CI 综合体验评分 v1')).toBeInTheDocument();
  expect(within(dialog).getByText('95–100')).toBeInTheDocument();
  expect(
    screen.queryByRole('region', { name: '综合评分详情' })
  ).not.toBeInTheDocument();
});
