import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import CiReportOverview from './CiReportOverview';
import type { CiJourney } from '../../types';
import type { CiReportContext, CiStageScoring } from '../../reportContext';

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

it('uses the published score and grade for the report overview', () => {
  render(<CiReportOverview journey={journey} context={context} day={day} />);
  const overview = screen.getByRole('region', { name: '报告概览' });
  const scoreButton = within(overview).getByRole('button', {
    name: '综合体验评分，87分，查看评分说明',
  });
  expect(scoreButton).toHaveTextContent(/87\s*\/ 100/);
  expect(within(overview).getByText('B 级')).toBeVisible();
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

it('shows the three report metrics and their full definitions on hover or focus', async () => {
  render(
    <CiReportOverview
      journey={journey}
      day={day}
      metricBoard={{
        dims: [],
        metrics: {
          stability: [],
          efficiency: [
            {
              label: '流水线挂死',
              cur: { v: '0' },
              base: { v: '—' },
              seg: '跨段',
            },
          ],
          interaction: [
            {
              label: 'PR 转绿时长 中位 / 90 分位(滚动 7 日)',
              cur: { v: '22.6 min / 6.0 h' },
              base: { v: '—' },
              seg: '全程',
            },
          ],
          cost: [
            {
              label: '无效机时占比',
              cur: { v: '2.8 机时(3.3%)' },
              base: { v: '—' },
              seg: '跨段',
            },
          ],
        },
      }}
    />
  );
  const cards = [
    {
      name: '流水线挂死数',
      value: '0 起',
      description: /运行大于 1 小时后被取消的流水线次数/,
      calculation: /状态为已取消、且持续时间 > 1 小时/,
    },
    {
      name: 'PR 转绿时长',
      value: '6.0 h',
      description: /PR 从第一次运行 CI 到第一次通过的时间 90 分位/,
      calculation: /截至当天的 7 天内.*取 P90/,
    },
    {
      name: '无效机时占比',
      value: '3.3%',
      description: /被取消或因平台故障失败的流水线所占执行时间的比例/,
      calculation: /平台侧故障失败的机时.*当天全部机时/,
    },
  ];
  expect(screen.queryByText('已评分阶段')).not.toBeInTheDocument();
  expect(screen.queryByText('痛点总数')).not.toBeInTheDocument();
  for (const { name, value, description, calculation } of cards) {
    const card = screen.getByRole('group', { name });
    expect(within(card).getByText(value)).toBeVisible();
    fireEvent.mouseEnter(card);
    await waitFor(() => expect(screen.getByText(description)).toBeVisible());
    expect(screen.getByText(calculation)).toBeVisible();
    fireEvent.mouseLeave(card);
  }
});

it('uses published metric aliases and leaves missing observations empty', () => {
  render(
    <CiReportOverview
      journey={journey}
      day={day}
      context={{
        ...context,
        metrics: [
          {
            dimension: '体验',
            label: 'PR 首次转绿时间（近 7 日 P90）',
            value: { v: '35 min' },
            score: null,
            weight: null,
          },
          {
            dimension: '成本',
            label: '无效机时',
            value: { v: '2.8 机时' },
            score: null,
            weight: null,
          },
        ],
      }}
    />
  );
  expect(
    within(screen.getByRole('group', { name: 'PR 转绿时长' })).getByText(
      '35 min'
    )
  ).toBeVisible();
  expect(
    within(screen.getByRole('group', { name: '流水线挂死数' })).getByText('—')
  ).toBeVisible();
  expect(
    within(screen.getByRole('group', { name: '无效机时占比' })).getByText('—')
  ).toBeVisible();
});

it('preserves a historical zero score and distinguishes an unscored report', () => {
  const { rerender } = render(<CiReportOverview journey={journey} day={day} />);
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
    />
  );
  expect(
    screen.getByRole('button', { name: /综合体验评分，未评估/ })
  ).toBeVisible();
  expect(screen.queryByText('/ 100')).not.toBeInTheDocument();
});

it('opens the CI scoring rules independently of the report details', () => {
  render(<CiReportOverview journey={journey} context={context} day={day} />);
  fireEvent.click(screen.getByRole('button', { name: '查看综合体验评分规则' }));
  const dialog = screen.getByRole('dialog', { name: '综合体验评分规则' });
  expect(within(dialog).getByText('CI 综合体验评分 v1')).toBeInTheDocument();
  expect(within(dialog).getByText('95–100')).toBeInTheDocument();
  expect(
    screen.queryByRole('region', { name: '综合评分详情' })
  ).not.toBeInTheDocument();
});
