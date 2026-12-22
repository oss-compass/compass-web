import { weeklySnapshot } from '../../server/weeklySnapshot';
import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { reportStageMetrics } from './journeySummary';
import CiJourneyPanorama from './CiJourneyPanorama';
import { problemKey } from '../../helpers';
import type {
  CiJourney,
  CiJourneyCell,
  CiJourneyStage,
  CiJourneyProblem,
} from '../../types';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => children,
}));

jest.mock('../PainTracking', () => ({
  ...jest.requireActual('../PainTracking'),
  CiPainTrackingButton: () => null,
}));

const day = '2026-11-03';
const cell: CiJourneyCell = {
  score: 80,
  word: '正常',
  disp: '1 min',
  name: '阶段耗时',
  probn: 0,
};
const stage = (seg: string): CiJourneyStage => ({
  seg,
  segscore: 80,
  cells: {
    stability: cell,
    efficiency: cell,
    interaction: cell,
    cost: cell,
  },
  stats: [],
  trend: { name: '阶段耗时趋势', series: [1, 2, 1] },
  stages: [],
  bare: [],
  problems: [],
});
const journey: CiJourney = {
  projectName: 'CI 仓库',
  workflow: 'ci',
  days: [day],
  boards: {
    [day]: {
      day,
      date: day,
      note: '',
      scores: null,
      stages: [stage('触发确认'), stage('编译')],
    },
  },
};
const props = { journey, repo: 'runtime', workflow: 'ci', day };
const getToggle = () => screen.getByRole('button', { name: /任务总结与痛点/ });

it('toggles the stage details and restores the metrics and pain sections', () => {
  render(<CiJourneyPanorama {...props} />);
  const details = screen.getByRole('region', { name: '旅程步骤详情' });
  expect(getToggle()).toHaveAttribute('aria-controls', details.id);
  expect(getToggle()).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(getToggle());
  expect(details).not.toBeVisible();
  expect(getToggle()).toHaveAttribute('aria-expanded', 'false');

  fireEvent.click(getToggle());
  expect(details).toBeVisible();
  expect(getToggle()).toHaveAttribute('aria-expanded', 'true');
  expect(within(details).getByRole('region', { name: '指标' })).toBeVisible();
  expect(within(details).getByRole('region', { name: '痛点' })).toBeVisible();
});

it('keeps historical stage details accessible while hiding their old scores', () => {
  render(<CiJourneyPanorama {...props} currentScoring={false} />);
  expect(
    screen.queryByRole('group', { name: '已评估的旅程步骤' })
  ).not.toBeInTheDocument();
  const directory = within(
    screen.getByRole('navigation', { name: '旅程名称' })
  );
  fireEvent.click(directory.getByRole('button', { name: /编译.*未评估/ }));
  expect(
    within(screen.getByRole('region', { name: '旅程步骤详情' })).getByRole(
      'region',
      { name: '指标' }
    )
  ).toBeVisible();
});

it('opens collapsed details when selecting a panorama card and keeps the directory in sync', () => {
  render(<CiJourneyPanorama {...props} />);
  fireEvent.click(getToggle());
  fireEvent.click(screen.getByTitle('编译 · 轻微影响'));

  expect(getToggle()).toHaveTextContent('编译');
  expect(getToggle()).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('region', { name: '旅程步骤详情' })).toBeVisible();
  const directory = screen.getByRole('navigation', { name: '旅程名称' });
  expect(
    within(directory).getByRole('button', { name: /编译/ })
  ).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(within(directory).getByRole('button', { name: /触发确认/ }));
  expect(getToggle()).toHaveTextContent('触发确认');
});

it('renders the supplied stages in source order with arrows even between parallel stages', () => {
  render(
    <CiJourneyPanorama
      {...props}
      weekly
      journey={{
        ...journey,
        boards: {
          [day]: {
            ...journey.boards[day],
            stages: [
              { ...stage('静态检查'), parallel: true },
              { ...stage('测试验证'), parallel: true },
              stage('反馈与修复'),
            ],
          },
        },
      }}
    />
  );
  const cards = screen.getByRole('group', { name: '已评估的旅程步骤' });
  expect(within(cards).getAllByLabelText('arrow-right')).toHaveLength(2);
  expect(within(cards).queryByText('∥')).not.toBeInTheDocument();
  const directory = screen.getByRole('navigation', { name: '旅程名称' });
  const entries = within(directory).getAllByRole('button');
  expect(entries).toHaveLength(3);
  expect(entries[0]).toHaveTextContent(/1\s*静态检查\s*LINT · 80 分/);
  expect(entries[1]).toHaveTextContent(/2\s*测试验证\s*VERIFY · 80 分/);
  expect(entries[2]).toHaveTextContent(
    /3\s*反馈与修复\s*FEEDBACK & FIX · 80 分/
  );
  expect(screen.queryByText('触发确认')).not.toBeInTheDocument();
});

const pain: CiJourneyProblem = {
  seg: '编译',
  kb: 'compile-failure',
  title: '编译环境缺少依赖',
  pri: 'P1',
  dim: '稳定性',
  dimkey: 'stability',
  cls: '待确认',
  mech: '依赖缺失',
  owner: '维护者',
  responsible_party: '业务团队',
  responsible_person: '李四',
  stages: {},
  impact: { runs: 1, prs: 1, streak_days: 1, window_total: 1 },
  runs: [],
  root: {
    status: 'pending',
    action: '在构建镜像中补齐依赖。',
    dest: 'CI 维护者',
  },
};

it.each([false, true])(
  'starts with the only stage pain expanded (weekly=%s)',
  (weekly) => {
    const currentJourney = {
      ...journey,
      boards: {
        [day]: {
          ...journey.boards[day],
          stages: [stage('触发确认'), { ...stage('编译'), problems: [pain] }],
        },
      },
    };
    render(
      <CiJourneyPanorama {...props} journey={currentJourney} weekly={weekly} />
    );

    const pains = within(screen.getByRole('region', { name: '痛点' }));
    expect(pains.getByRole('region', { name: '根因分析' })).toBeVisible();
    const toggle = pains.getByRole('button', { name: '收起痛点详情' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    expect(
      pains.queryByRole('region', { name: '根因分析' })
    ).not.toBeInTheDocument();
    expect(pains.getByRole('button', { name: '展开痛点详情' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  }
);

it('shows all pains on the panorama and defaults the detail to the business team', async () => {
  const platformPain = {
    ...pain,
    title: '工具脚本失败',
    responsible_party: '平台',
  };
  render(
    <CiJourneyPanorama
      {...props}
      journey={{
        ...journey,
        boards: {
          [day]: {
            ...journey.boards[day],
            stages: [{ ...stage('编译'), problems: [platformPain, pain] }],
            unsegProblems: [{ ...platformPain, seg: null }],
          },
        },
      }}
    />
  );

  const pains = within(screen.getByRole('region', { name: '痛点' }));
  const business = pains.getByRole('button', { name: '业务团队痛点 1' });
  const other = pains.getByRole('button', { name: '非业务团队痛点 1' });
  expect(business).toHaveAttribute('aria-pressed', 'true');
  expect(other).toHaveAttribute('aria-pressed', 'false');
  expect(pains.getByText('1 项')).toBeVisible();
  expect(pains.getByRole('button', { name: /编译环境缺少依赖/ })).toBeVisible();
  expect(
    pains.queryByRole('button', { name: /工具脚本失败/ })
  ).not.toBeInTheDocument();
  expect(pains.getByText('P1 关键卡点')).toHaveStyle({
    background: '#fffbeb',
    borderColor: '#fde68a',
    color: '#f4840c',
  });

  const count = screen.getByLabelText('痛点：2');
  fireEvent.mouseEnter(count);
  await waitFor(() => expect(screen.getByRole('tooltip')).toBeVisible());
  const summary = within(screen.getByRole('tooltip'));
  expect(summary.getByText('业务团队痛点 1 项')).toBeVisible();
  expect(summary.getByText('非业务团队痛点 1 项')).toBeVisible();
  fireEvent.mouseLeave(count);

  fireEvent.click(other);
  expect(other).toHaveAttribute('aria-pressed', 'true');
  expect(pains.getByText('1 项')).toBeVisible();
  expect(pains.getByRole('button', { name: /工具脚本失败/ })).toBeVisible();
  expect(
    pains.queryByRole('button', { name: /编译环境缺少依赖/ })
  ).not.toBeInTheDocument();
  expect(pains.getByRole('region', { name: '根因分析' })).toBeVisible();

  const directory = within(
    screen.getByRole('navigation', { name: '旅程名称' })
  );
  fireEvent.click(directory.getByRole('button', { name: /跨段\/未映射/ }));
  const unsegPains = within(screen.getByRole('region', { name: '痛点' }));
  expect(
    unsegPains.getByRole('button', { name: '非业务团队痛点 1' })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(unsegPains.getByText('1 项')).toBeVisible();
  expect(
    unsegPains.getByRole('button', { name: /工具脚本失败/ })
  ).toBeVisible();
  fireEvent.click(unsegPains.getByRole('button', { name: '业务团队痛点 0' }));
  expect(unsegPains.getByText('当前筛选下暂无痛点。')).toBeVisible();
});

it.each([
  [0, '完全阻塞'],
  [3, '关键卡点'],
  [59.9, '关键卡点'],
  [60, '显著影响'],
  [80, '轻微影响'],
  [95, '极致体验'],
  [100, '极致体验'],
])(
  'derives stage status %s independently of the dimension status',
  (segscore, label) => {
    render(
      <CiJourneyPanorama
        {...props}
        journey={{
          ...journey,
          boards: {
            [day]: {
              ...journey.boards[day],
              stages: [{ ...stage('编译'), segscore }],
            },
          },
        }}
      />
    );
    expect(screen.getByTitle(`编译 · ${label}`)).toHaveTextContent(label);
  }
);

it('defaults to a high-risk stage, shows its grade guide on focus and excludes invalid scores', async () => {
  render(
    <CiJourneyPanorama
      {...props}
      journey={{
        ...journey,
        boards: {
          [day]: {
            ...journey.boards[day],
            stages: [
              stage('触发确认'),
              { ...stage('编译'), segscore: 3 },
              { ...stage('结果反馈'), segscore: NaN },
              { ...stage('系统测试'), segscore: 101 },
            ],
          },
        },
      }}
    />
  );
  expect(getToggle()).toHaveTextContent('编译');
  expect(screen.queryByText('系统测试')).not.toBeInTheDocument();
  const card = screen.getByTitle('编译 · 关键卡点');
  fireEvent.focus(within(card).getByText('关键卡点'));
  await waitFor(() => expect(screen.getByText('等级说明')).toBeVisible());
  expect(screen.getByText('中文')).toBeVisible();
  expect(
    screen.getByText((_, element) => element?.textContent === 'P1_CRITICAL当前')
  ).toBeVisible();
});

it('reopens collapsed details for external problem jumps, including unmapped problems', () => {
  jest.useFakeTimers();
  const unmapped = { ...pain, seg: null, responsible_party: '平台' };
  const journeyWithUnmappedProblem = {
    ...journey,
    boards: {
      [day]: { ...journey.boards[day], unsegProblems: [unmapped] },
    },
  };
  const { rerender, unmount } = render(
    <CiJourneyPanorama {...props} journey={journeyWithUnmappedProblem} />
  );
  try {
    ['编译', '__unseg'].forEach((seg, index) => {
      fireEvent.click(getToggle());
      rerender(
        <CiJourneyPanorama
          {...props}
          journey={journeyWithUnmappedProblem}
          focus={{ seg, probKey: problemKey(unmapped), nonce: index + 1 }}
        />
      );
      expect(getToggle()).toHaveAttribute('aria-expanded', 'true');
      expect(getToggle()).toHaveTextContent(
        seg === '__unseg' ? '跨段/未映射' : seg
      );
      expect(
        screen.getByRole('region', { name: '旅程步骤详情' })
      ).toBeVisible();
    });
    const pains = within(screen.getByRole('region', { name: '痛点' }));
    expect(
      pains.getByRole('button', { name: '非业务团队痛点 1' })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(pains.getByText(unmapped.title)).toBeVisible();
  } finally {
    unmount();
    jest.useRealTimers();
  }
});

it('hides unevaluated steps in both lists and selects a visible step when the day changes', () => {
  const nextDay = '2026-11-04';
  const thirdDay = '2026-11-05';
  const unevaluated = { ...stage('编译'), segscore: null };
  const currentJourney = {
    ...journey,
    boards: {
      ...journey.boards,
      [nextDay]: {
        ...journey.boards[day],
        stages: [unevaluated, { ...stage('触发确认'), segscore: 0 }],
      },
      [thirdDay]: { ...journey.boards[day], stages: [unevaluated] },
    },
  };
  const { rerender } = render(
    <CiJourneyPanorama {...props} journey={currentJourney} />
  );
  fireEvent.click(screen.getByTitle('编译 · 轻微影响'));

  rerender(
    <CiJourneyPanorama {...props} journey={currentJourney} day={nextDay} />
  );
  const directory = screen.getByRole('navigation', { name: '旅程名称' });
  expect(screen.queryByTitle(/^编译 ·/)).not.toBeInTheDocument();
  expect(
    within(directory).queryByRole('button', { name: /编译/ })
  ).not.toBeInTheDocument();
  expect(screen.getByTitle('触发确认 · 完全阻塞')).toBeVisible();
  expect(
    within(directory).getByRole('button', { name: /触发确认.*0 分/ })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(getToggle()).toHaveTextContent('触发确认');

  rerender(
    <CiJourneyPanorama {...props} journey={currentJourney} day={thirdDay} />
  );
  expect(screen.getByText('当日暂无已评估的旅程步骤。')).toBeVisible();
  expect(
    screen.queryByRole('navigation', { name: '旅程名称' })
  ).not.toBeInTheDocument();
});

it('shows stage counts and matching details for an evaluated step', () => {
  const zeroCell = { ...cell, name: '失败执行数', disp: '0 次', score: 0 };
  const failureMessage = `${'dependency-check-failed/'.repeat(
    16
  )}\n编译器退出码：1`;
  const timestamp = '2026-11-28T02:47:56+00:00';
  const longJob = 'CodeCheck_precommit_'.repeat(15);
  const invalidTimestamp = 'unrecognized-timestamp-'.repeat(15);
  const withRecommendations: CiJourneyProblem = {
    ...pain,
    responsible_party: '基础设施团队',
    recommendations: [
      { action: '在构建镜像中补齐依赖。', executor: 'CI 维护者' },
      { action: '增加依赖预检。' },
    ],
    runs: [
      {
        n: null,
        id: '948127',
        pr: null,
        t: '11:31',
        stage: 'Compile',
        job: 'CodeCheck_precommit',
        msg: failureMessage,
      },
      {
        n: 24173,
        id: '24173',
        pr: '12036',
        t: timestamp,
        stage: 'Compile',
        job: longJob,
        msg: null,
      },
      {
        n: null,
        id: 'third-party-run-'.repeat(15),
        pr: null,
        t: invalidTimestamp,
        stage: 'Compile',
        job: null,
        msg: null,
      },
    ],
    root: {
      ...pain.root,
      status: 'partial',
      cause: '构建镜像缺少编译依赖。',
      guess: '镜像更新时可能漏装依赖。',
      evidence: ['日志显示依赖缺失'],
    },
    impact: { runs: 1, prs: 0, cross: ['段内份额 50%'] },
  };
  const currentStage: CiJourneyStage = {
    ...stage('编译'),
    cells: {
      stability: zeroCell,
      efficiency: { ...cell, score: 51, fallback: true },
      interaction: { ...zeroCell, score: null },
      cost: { ...cell, disp: '—' },
    },
    problems: [
      withRecommendations,
      withRecommendations,
      {
        ...pain,
        title: '执行耗时偏长',
        responsible_party: null,
        responsible_person: null,
        impact: { runs: null, prs: null },
        root: { status: 'pending', action: '  ' },
      },
    ],
    stats: [{ label: '问题', v: 99 }],
    bare: ['Compile'],
    trend: { name: '阶段中位耗时', series: [1, 2] },
  };
  const currentJourney: CiJourney = {
    ...journey,
    boards: { [day]: { ...journey.boards[day], stages: [currentStage] } },
  };
  render(<CiJourneyPanorama {...props} journey={currentJourney} />);
  const cardStats = screen.getByRole('group', { name: '编译统计' });
  expect(within(cardStats).getByLabelText('痛点：2')).toHaveTextContent('2');
  expect(within(cardStats).getByLabelText('指标：1')).toHaveTextContent('1');
  expect(within(cardStats).getByLabelText('建议：2')).toHaveTextContent('2');
  expect(cardStats).not.toHaveTextContent('99');

  const observations = screen.getByRole('region', { name: '指标' });
  expect(within(observations).getAllByRole('listitem')).toHaveLength(1);
  expect(observations).toHaveTextContent('失败执行数');
  expect(observations).toHaveTextContent('0 次');
  expect(within(observations).getByText('稳定性')).toBeVisible();
  expect(within(observations).getByText('交互体验')).toBeVisible();
  expect(observations).not.toHaveTextContent('阶段耗时');

  expect(screen.queryByText('四维明细')).not.toBeInTheDocument();
  expect(screen.queryByText('阶段中位耗时')).not.toBeInTheDocument();
  expect(screen.queryByText('具体定位')).not.toBeInTheDocument();
  const pains = screen.getByRole('region', { name: '痛点' });
  fireEvent.click(
    within(pains).getByRole('button', { name: '业务团队痛点 0' })
  );
  expect(pains).toHaveTextContent('2 项');
  const card = within(pains).getByRole('button', { name: /编译环境缺少依赖/ });
  expect(card).toHaveTextContent(
    /编译环境缺少依赖.*责任方：基础设施团队.*P1.*影响 1 Run.*影响 0 PR/
  );
  expect(card).not.toHaveTextContent('稳定性');
  expect(
    screen.queryByRole('region', { name: '建议' })
  ).not.toBeInTheDocument();
  fireEvent.click(card);
  const rootCause = within(pains).getByRole('region', { name: '根因分析' });
  expect(rootCause).toHaveTextContent('构建镜像缺少编译依赖。');
  expect(rootCause).toHaveTextContent('镜像更新时可能漏装依赖。');
  expect(rootCause).not.toHaveTextContent('部分已核（含推测）');
  const recommendations = within(pains).getByRole('region', { name: '建议' });
  expect(within(recommendations).getAllByRole('listitem')).toHaveLength(2);
  expect(recommendations).toHaveTextContent('在构建镜像中补齐依赖。');
  expect(recommendations).toHaveTextContent('CI 维护者');
  expect(recommendations).toHaveTextContent('增加依赖预检。');
  expect(pains).toHaveTextContent('日志显示依赖缺失');
  fireEvent.click(within(pains).getByRole('button', { name: /关联执行记录/ }));
  const records = within(pains).getByRole('table');
  expect(records).toHaveTextContent('948127');
  expect(
    within(records).getByRole('columnheader', { name: '触发时间' })
  ).toBeVisible();
  expect(within(records).getByRole('cell', { name: '11:31' })).toBeVisible();
  expect(within(records).getByTitle(timestamp)).toHaveTextContent(
    '2026/11/28 10:47'
  );
  expect(within(records).getByTitle(timestamp)).toHaveClass('truncate');
  expect(within(records).getByTitle(invalidTimestamp)).toHaveClass('truncate');
  expect(within(records).getByTitle(longJob)).toHaveClass('truncate');
  expect(
    within(records).getByRole('columnheader', { name: '失败任务' })
  ).toBeVisible();
  expect(
    within(records).getByRole('cell', { name: 'CodeCheck_precommit' })
  ).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(
    within(records).getByRole('button', {
      name: '查看执行记录 948127 的失败信息',
    })
  );
  const failureDetail = within(
    screen.getByRole('dialog', { name: '失败信息 / 说明' })
  );
  expect(failureDetail.getByText('执行记录 948127')).toBeInTheDocument();
  expect(failureDetail.getByText(/编译器退出码：1/).textContent).toBe(
    failureMessage
  );
  expect(within(pains).queryByRole('link')).not.toBeInTheDocument();
  expect(pains).not.toHaveTextContent('判据');
  expect(pains).not.toHaveTextContent('段内份额');
  expect(within(pains).getByText('责任方：—')).toBeVisible();
  expect(within(pains).getByText('影响 Run 数未知')).toBeVisible();
  expect(pains).not.toHaveTextContent('责任人');
});

it.each([
  { latency: '—', missingReply: '—', count: 1 },
  { latency: '—', missingReply: '100.0%', count: 2 },
  { latency: '24 s', missingReply: '0.0%', count: 3 },
])(
  'shows $count trigger confirmation observations based on the report values',
  ({ latency, missingReply, count }) => {
    const triggerStage: CiJourneyStage = {
      ...stage('触发确认'),
      cells: {
        stability: { ...cell, name: '触发失败数(含启动失败)', disp: '0 起' },
        efficiency: { ...cell, name: '确认时延中位', disp: latency },
        interaction: { ...cell, name: '无确认回帖率', disp: missingReply },
        cost: { ...cell, fallback: true },
      },
    };
    render(
      <CiJourneyPanorama
        {...props}
        journey={{
          ...journey,
          boards: { [day]: { ...journey.boards[day], stages: [triggerStage] } },
        }}
      />
    );

    const stats = screen.getByRole('group', { name: '触发确认统计' });
    expect(within(stats).getByLabelText(`指标：${count}`)).toBeVisible();
    const observations = screen.getByRole('region', { name: '指标' });
    expect(within(observations).getByText(`指标 ${count}`)).toBeVisible();
    expect(within(observations).getAllByRole('listitem')).toHaveLength(count);
    expect(observations).toHaveTextContent('触发失败数(含启动失败)');
    expect(observations).toHaveTextContent('0 起');
  }
);

it('shows a one-line metric description and opens the full definition on hover and focus', async () => {
  const currentStage = stage('编译');
  const currentJourney: CiJourney = {
    ...journey,
    boards: {
      [day]: {
        ...journey.boards[day],
        stages: [
          {
            ...currentStage,
            cells: {
              stability: { ...cell, name: '段失败率(全车道)', disp: '0 起' },
              efficiency: { ...cell, name: '阶段耗时中位', disp: '10 s' },
              interaction: { ...cell, fallback: true },
              cost: { ...cell, fallback: true },
            },
          },
        ],
      },
    },
  };
  render(<CiJourneyPanorama {...props} journey={currentJourney} />);

  const observations = within(screen.getByRole('region', { name: '指标' }));
  const [failureCard, durationCard] = observations.getAllByRole('listitem');
  expect(within(failureCard).getByText('阶段失败率')).toBeVisible();
  expect(within(failureCard).getByText('稳定性')).toBeVisible();
  expect(within(failureCard).getByText('平台侧')).toBeVisible();
  expect(within(failureCard).getByText('0 起')).toBeVisible();
  const description = /进入本阶段的流水线执行中，各类原因导致失败的比例/;
  expect(within(failureCard).getByText(description)).toHaveClass('truncate');
  expect(within(durationCard).getByText('效率')).toBeVisible();
  expect(within(durationCard).getByText('业务侧')).toBeVisible();
  expect(observations.queryByText('计算方式')).not.toBeInTheDocument();

  fireEvent.mouseEnter(failureCard);
  await waitFor(() =>
    expect(screen.getByText(description, { selector: 'dd' })).toBeVisible()
  );
  expect(
    screen.getByText('本阶段失败 Run 数 ÷ 触达本阶段的 Run 数 × 100%')
  ).toBeVisible();
  expect(screen.getByText('本条日报展示的是失败次数。')).toBeVisible();
  fireEvent.mouseLeave(failureCard);

  expect(durationCard).toHaveAttribute('tabindex', '0');
  fireEvent.focus(durationCard);
  await waitFor(() =>
    expect(screen.getByText(/对当天各条流水线在本阶段的耗时/)).toBeVisible()
  );
});

it('shows zero counts and explicit empty states when no stage observations or suggestions are available', () => {
  const currentStage = stage('编译');
  currentStage.cells = {
    stability: { ...cell, fallback: true },
    efficiency: { ...cell, disp: '—' },
    interaction: { ...cell, name: '' },
    cost: { ...cell, disp: '' },
  };
  render(
    <CiJourneyPanorama
      {...props}
      journey={{
        ...journey,
        boards: { [day]: { ...journey.boards[day], stages: [currentStage] } },
      }}
    />
  );
  const cardStats = screen.getByRole('group', { name: '编译统计' });
  ['痛点', '指标', '建议'].forEach((label) => {
    expect(within(cardStats).getByLabelText(`${label}：0`)).toHaveTextContent(
      '0'
    );
  });
  expect(screen.getByRole('region', { name: '指标' })).toHaveTextContent(
    '本步骤暂无阶段指标'
  );
  expect(
    screen.queryByRole('region', { name: '建议' })
  ).not.toBeInTheDocument();
  const pains = screen.getByRole('region', { name: '痛点' });
  expect(within(pains).getByRole('heading', { name: '痛点' })).toBeVisible();
  expect(pains).toHaveTextContent('0 项');
  expect(pains).toHaveTextContent('该步骤当日暂无痛点。');
});

it('shows pain details for an unassessed stage without the scoring breakdown', () => {
  render(
    <CiJourneyPanorama
      {...props}
      journey={{
        ...journey,
        boards: {
          [day]: {
            ...journey.boards[day],
            stages: [{ ...stage('编译'), segscore: null, problems: [pain] }],
          },
        },
      }}
      scoring={{
        version: 'ci-experience-v1',
        total: null,
        grade: null,
        stage_count: 0,
        revision: 1,
        calculated_at: day,
        stages: {
          编译: {
            state: 'evaluated',
            score: null,
            reason: '该阶段缺少有效指标分',
            band: null,
            pain_count: 1,
            excluded_pain_count: 0,
            metrics: [],
            metric_count: 0,
            metric_average: null,
          },
        },
      }}
    />
  );

  expect(screen.getByText('当日暂无已评估的旅程步骤。')).toBeVisible();
  expect(
    screen.getByRole('button', { name: /编译环境缺少依赖/ })
  ).toBeVisible();
  expect(screen.queryByText('查看步骤得分计算')).not.toBeInTheDocument();
  expect(screen.queryByText('该阶段缺少有效指标分')).not.toBeInTheDocument();
});

it('shows all five weekly stages with their mapped platform and business observations', () => {
  const weeklyStages = weeklySnapshot.stages.pypto;
  const stages = Object.keys(weeklyStages).map((seg) => ({
    ...stage(seg),
    segscore: seg === '构建准备' ? null : 80,
  }));
  render(
    <CiJourneyPanorama
      {...props}
      weekly
      weeklyStages={weeklyStages}
      journey={{
        ...journey,
        boards: { [day]: { ...journey.boards[day], stages } },
      }}
    />
  );
  const steps = within(screen.getByRole('group', { name: '旅程步骤' }));
  const preparation = within(steps.getByRole('button', { name: /构建准备/ }));
  expect(preparation.getByText('本次未评估')).toBeVisible();
  expect(preparation.getByText('Not Evaluated')).toBeVisible();
  expect(preparation.queryByRole('group')).toBeNull();
  expect(steps.getByRole('group', { name: '编译统计' })).toBeVisible();
  const metrics = within(screen.getByRole('region', { name: '指标' }));
  for (const [name, platform, business] of [
    ['构建准备', 2, 0],
    ['静态检查', 1, 1],
    ['编译', 1, 1],
    ['测试验证', 2, 3],
    ['反馈与修复', 2, 1],
  ] as const) {
    fireEvent.click(steps.getByRole('button', { name: new RegExp(name) }));
    expect(metrics.queryAllByText('平台侧')).toHaveLength(platform);
    expect(metrics.queryAllByText('业务侧')).toHaveLength(business);
    expect(metrics.queryByText('阶段耗时')).toBeNull();
    if (name === '编译') {
      expect(metrics.getByText('代码验证 P50（≤10 分钟）')).toBeVisible();
      expect(metrics.getByText('11.2 min')).toBeVisible();
    }
  }
});

it('scores preparation by pain count when only platform-side cells exist', () => {
  const preparation = {
    ...stage('构建准备'),
    segscore: 100,
    cells: {
      stability: { ...cell, name: '阶段失败率（全车道）', disp: '0.6%' },
      efficiency: { ...cell, name: '阶段耗时中位', disp: '0.1 min' },
      interaction: { ...cell, fallback: true },
      cost: { ...cell, fallback: true },
    },
  };
  const stages = [preparation, stage('编译')];
  render(
    <CiJourneyPanorama
      {...props}
      weekly
      journey={{
        ...journey,
        boards: { [day]: { ...journey.boards[day], stages } },
      }}
      scoring={{
        version: 'ci-experience-v2',
        total: 80,
        grade: 'B',
        stage_count: 1,
        revision: 1,
        calculated_at: day,
        stages: {
          构建准备: {
            state: 'evaluated',
            score: null,
            reason: null,
            band: null,
            pain_count: 0,
            excluded_pain_count: 0,
            metrics: [],
            metric_count: 0,
            metric_average: null,
          },
        },
      }}
    />
  );
  fireEvent.click(
    within(screen.getByRole('group', { name: '已评估的旅程步骤' })).getByRole(
      'button',
      { name: /构建准备/ }
    )
  );
  const metrics = within(screen.getByRole('region', { name: '指标' }));
  expect(metrics.getAllByText('平台侧')).toHaveLength(2);
  expect(metrics.queryByText('业务侧')).toBeNull();
  expect(metrics.getByText('平台/基建失败率')).toBeVisible();
  expect(metrics.getByText('Flaky 率（平台/基建侧）')).toBeVisible();
  expect(metrics.getAllByText('本期暂无数据')).toHaveLength(2);
  expect(metrics.queryByText('阶段失败率')).toBeNull();
  expect(metrics.queryByText('阶段耗时中位')).toBeNull();
  expect(metrics.queryByText('0.6%')).toBeNull();
  expect(metrics.queryByText('0.1 min')).toBeNull();
  expect(
    within(screen.getByRole('group', { name: '已评估的旅程步骤' })).getByText(
      '100'
    )
  ).toBeVisible();
});

it('uses V2 observations by ID even when the same week has snapshot data', () => {
  const metrics = reportStageMetrics(
    {
      ...stage('构建准备'),
      observations: [
        {
          metric_id: 'environment_flaky',
          side: 'platform',
          value: null,
          unit: '%',
        },
        {
          metric_id: 'platform_stability',
          side: 'platform',
          value: 0,
          unit: '%',
        },
      ],
    },
    weeklySnapshot.stages.pypto['构建准备']
  );
  expect(metrics?.map((m) => m.value)).toEqual(['0.00%', '本期暂无数据']);
});
