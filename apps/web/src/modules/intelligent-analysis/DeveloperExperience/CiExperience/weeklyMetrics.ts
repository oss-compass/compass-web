import type { CiReportWeek } from './api';

export const metricWeek = { week_start: '2026-11-30', week_end: '2026-12-06' };
export const matchesMetricWeek = (week?: CiReportWeek) =>
  week?.week_start === metricWeek.week_start &&
  week.week_end === metricWeek.week_end;

const testScale = '0% / 0.2% / 0.5% / 1.5% / 3%。测试执行不足 20 次不评分。';

export const weeklyMetrics = [
  {
    id: 'platform_stability',
    name: '平台/基建稳定性',
    side: '平台侧',
    stages: ['构建准备', '静态检查', '编译', '测试验证'],
    description:
      '衡量外部平台和 CANN 基础设施故障对构建的影响，排除业务代码故障。',
    calculation:
      '平台/基建故障失败数 ÷ 已完结构建总数 × 100%。完结构建包括成功和失败，不含取消。',
    scale: '0% / 1% / 2.5% / 5% / 10%。T4 微量仓（不足 20 次）不评分。',
  },
  {
    id: 'repeat_waste',
    name: '重复触发浪费',
    side: '平台侧',
    stages: ['反馈与修复'],
    description:
      '统计已绿重跑、失败后未改码重跑和新旧重叠空跑，排除 Flaky 变绿和平台/基建故障。',
    calculation: '三类重复运行的叶任务机时之和 ÷ 总叶任务机时 × 100%。',
    scale: '0% / 1% / 3% / 6% / 12%。T4 微量仓（不足 20 次）不评分。',
  },
  {
    id: 'environment_flaky',
    name: 'Flaky 率（平台/基建侧）',
    diagnostic: true,
    side: '平台侧',
    stages: ['构建准备', '测试验证', '反馈与修复'],
    description: '相同代码版本因平台或环境故障失败，重跑后通过。',
    calculation: '平台/环境 Flaky 次数 ÷ 已完结构建总数 × 100%。',
    scale: '仅作诊断，已计入稳定性，不重复扣分。',
  },
  {
    id: 'case_flaky',
    name: 'Flaky 率（业务侧）',
    aliases: ['Flaky 率（项目侧）'],
    side: '业务侧',
    stages: ['测试验证', '反馈与修复'],
    description:
      '相同代码版本的真实测试用例先失败后通过，排除编译或基线变动导致的通过。',
    calculation: '真实用例 Flaky 次数 ÷ 测试阶段实际执行总数 × 100%。',
    scale: testScale,
  },
  {
    id: 'gate_efficiency',
    name: '门禁与构建效率',
    side: '业务侧',
    stages: ['静态检查', '编译', '测试验证'],
    description:
      '仅统计通过的 PR 门禁构建（COMPLETED）。代码检查、代码验证、功能验证目标分别为 ≤5、≤10、≤15 分钟。',
    calculation:
      '按端到端耗时中位数（P50）计分。30 分钟内完成数 ÷ 绿灯 PR 构建数 × 100% 为按时达标率，目标 ≥80%。',
    scale:
      '0 / 20 / 30 / 45 / 90 分钟。绿灯 PR 不足 10 次或 T4 微量仓（不足 20 次）不评分。',
  },
  {
    id: 'test_crash_timeout',
    name: '测试异常崩溃/超时率',
    side: '业务侧',
    stages: ['测试验证'],
    description:
      '统计段错误、进程中止或超时导致的测试失败，关注在至少 2 个 PR 中复现的测试套或用例。',
    calculation: '崩溃或超时的测试失败数 ÷ 测试阶段实际执行总数 × 100%。',
    scale: testScale,
  },
] as const;

export type WeeklyMetricName = (typeof weeklyMetrics)[number]['name'];
export type WeeklyMetricResult = {
  value: string | null;
  score?: number | null;
  grade?: string;
  onTime?: string | null;
};
export type WeeklyResults = Record<WeeklyMetricName, WeeklyMetricResult>;
export type WeeklyStageMetric = {
  name: WeeklyMetricName;
  value: string;
  detail?: string;
};
const gateDetails: Record<string, string> = {
  静态检查: '代码检查 P50（≤5 分钟）',
  编译: '代码验证 P50（≤10 分钟）',
  测试验证: '功能验证 P50（≤15 分钟）',
};

export const stageMetricDefinitions = (stage: string) =>
  weeklyMetrics
    .filter((metric) => metric.stages.some((seg) => seg === stage))
    .map(({ name, id }) => ({
      id,
      name,
      detail: name === '门禁与构建效率' ? gateDetails[stage] : undefined,
    }));

export type WeeklyStages = Record<string, WeeklyStageMetric[]>;
export type WeeklySnapshot = {
  stages: Record<string, WeeklyStages>;
  totals: Record<
    (typeof weeklyMetrics)[number]['side'],
    { score: number; grade: string }
  >;
  overall: WeeklyResults;
  repositories: Record<string, WeeklyResults>;
};

export const scoreScale =
  '各项阈值依次对应 100、90（优秀）、80（达标）、60（预警）、0 分，区间内线性插值，超过末档阈值为 0 分。';
