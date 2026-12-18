import source from '../rawdata/metrics_full_2026-11-30.json';
import type {
  WeeklyResults,
  WeeklySnapshot,
  WeeklyStages,
} from '../weeklyMetrics';

const stability = source['平台/基建稳定性'];
const waste = source.重复触发浪费;
const flaky = source['Flaky 率（抖动率）'];
const efficiency = source.门禁与构建效率;
const crashes = source['测试异常崩溃/超时率'];

const rating = <T extends number | null>(row: { 评分: T; 评级: string }) => ({
  score: row.评分,
  grade: row.评级,
});

// 各指标排序不同，按仓名关联，不能按行号拼接。
function readMetric<T extends { 仓名: string }>(
  rows: T[],
  overall: Omit<T, '仓名'>,
  repo?: string
): Omit<T, '仓名'> {
  if (!repo) return overall;
  const row = rows.find((item) => item.仓名 === repo);
  if (!row) throw new Error(`缺少 ${repo} 的周指标`);
  return row;
}

function results(repo?: string): WeeklyResults {
  const platform = readMetric(
    stability.单仓评估['平台/基建侧'].指标,
    stability.全仓评估['平台/基建侧'].指标,
    repo
  );
  const reruns = readMetric(
    waste.单仓评估['平台/基建侧'].指标,
    waste.全仓评估['平台/基建侧'].指标,
    repo
  );
  const environment = readMetric(
    flaky.单仓评估['平台/基建侧'].指标,
    flaky.全仓评估['平台/基建侧'].指标,
    repo
  );
  const tests = readMetric(
    flaky.单仓评估.项目侧.指标,
    flaky.全仓评估.项目侧.指标,
    repo
  );
  const gate = readMetric(
    efficiency.单仓评估.项目侧.指标,
    efficiency.全仓评估.项目侧.指标,
    repo
  );
  const errors = readMetric(
    crashes.单仓评估.项目侧.指标,
    crashes.全仓评估.项目侧.指标,
    repo
  );
  return {
    '平台/基建稳定性': { value: platform.失败占比, ...rating(platform) },
    重复触发浪费: { value: reruns.重复浪费机时占比, ...rating(reruns) },
    'Flaky 率（平台/基建侧）': { value: environment['平台/环境 Flaky 占比'] },
    'Flaky 率（业务侧）': {
      value: tests['真实用例 Flaky 占比'],
      ...rating(tests),
    },
    门禁与构建效率: {
      value: gate.端到端P50,
      onTime: gate['30min达标率'],
      ...rating(gate),
    },
    '测试异常崩溃/超时率': {
      value: errors['崩溃/超时占比'],
      ...rating(errors),
    },
  };
}

function stageResults(repo: string, rows: WeeklyResults): WeeklyStages {
  function objective<T extends { 仓名: string }>(items: T[]): T {
    const row = items.find((item) => item.仓名 === repo);
    if (!row) throw new Error(`缺少 ${repo} 的阶段指标`);
    return row;
  }
  const failures = objective(
    stability.单仓评估['平台/基建侧'].客观数据
  ).五阶段明细;
  const environment = objective(
    flaky.单仓评估['平台/基建侧'].客观数据
  ).五阶段明细;
  const reruns = objective(waste.单仓评估['平台/基建侧'].客观数据).五阶段明细;
  const times = objective(efficiency.单仓评估.项目侧.客观数据)[
    'PR三段壁钟P50(min)'
  ];
  const platform = (stage: keyof typeof failures) => ({
    name: '平台/基建稳定性' as const,
    value: failures[stage].失败占比 ?? '—',
    detail: '该阶段平台/基建失败数 ÷ 该阶段完结数 × 100%。',
  });
  const diagnostic = (stage: keyof typeof environment) => ({
    name: 'Flaky 率（平台/基建侧）' as const,
    value: environment[stage].Flaky占比 ?? '—',
    detail: '该阶段平台/环境 Flaky 次数 ÷ 该阶段完结数 × 100%。',
  });
  const gate = (key: keyof typeof times, target: number) => ({
    name: '门禁与构建效率' as const,
    value: times[key] == null ? '—' : `${times[key]} min`,
    detail: `${key} P50（≤${target} 分钟）`,
  });
  const businessFlaky = {
    name: 'Flaky 率（业务侧）' as const,
    value: rows['Flaky 率（业务侧）'].value ?? '—',
  };
  return {
    构建准备: [platform('构建准备'), diagnostic('构建准备')],
    静态检查: [platform('静态检查'), gate('代码检查', 5)],
    编译: [platform('编译'), gate('代码验证', 10)],
    测试验证: [
      platform('测试验证'),
      diagnostic('测试验证'),
      businessFlaky,
      gate('功能验证', 15),
      {
        name: '测试异常崩溃/超时率',
        value: rows['测试异常崩溃/超时率'].value ?? '—',
      },
    ],
    反馈与修复: [
      {
        name: '重复触发浪费',
        value: reruns.反馈与修复.浪费占比 ?? '—',
        detail: '该阶段重复浪费机时 ÷ 该阶段总机时 × 100%。',
      },
      diagnostic('反馈与修复'),
      businessFlaky,
    ],
  };
}

const repositories = Object.fromEntries(
  stability.单仓评估['平台/基建侧'].指标.map(({ 仓名 }) => [
    仓名,
    results(仓名),
  ])
);
export const weeklySnapshot: WeeklySnapshot = {
  totals: {
    平台侧: rating(source.综合评分['平台/基建侧综合分']),
    业务侧: rating(source.综合评分.项目侧综合分),
  },
  overall: results(),
  repositories,
  stages: Object.fromEntries(
    Object.entries(repositories).map(([repo, rows]) => [
      repo,
      stageResults(repo, rows),
    ])
  ),
};
