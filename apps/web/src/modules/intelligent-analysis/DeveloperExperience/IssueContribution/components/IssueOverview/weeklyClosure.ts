import type { IssueOverviewV2PainSummary } from '../../types';

/** 上方按实际闭环周计数，下方按报告周期展示周末状态。 */
export const getWeeklyClosureData = (summary?: IssueOverviewV2PainSummary) => {
  const ready = summary?.periodsReady !== false;
  const periods = ready
    ? [...(summary?.periods ?? [])].sort((a, b) =>
        a.period.localeCompare(b.period)
      )
    : [];
  const closures = ready ? summary?.weeklyClosures ?? [] : [];
  return {
    periods,
    value: summary ? String(summary.counts.resolved ?? 0) : '-',
    trend: {
      periods: closures.map(({ period }) => period),
      values: closures.map(({ count }) => count),
    },
    note: '按北京时间周一至周日统计每周闭环的问题数。',
  };
};
