import type { IssueOverviewV2PainSummary } from '../../types';
import { getWeeklyClosureData } from './weeklyClosure';

const week = '2026-10-19_to_2026-10-25';
const next = '2026-10-26_to_2026-11-01';
const summary: IssueOverviewV2PainSummary = {
  total: 637,
  counts: { resolved: 9, historical: 216 },
  closeRate: 2.1,
  priorities: [],
  repoOptions: [],
  stageOptions: [],
  periods: [
    {
      period: next,
      total: 20,
      counts: { resolved: 8 },
      closeRate: 40,
      priorities: [],
    },
    {
      period: week,
      total: 10,
      counts: { resolved: 3 },
      closeRate: 30,
      priorities: [],
    },
  ],
  weeklyClosures: [
    { period: week, count: 8 },
    { period: next, count: 0 },
  ],
  undatedClosures: 1,
};

it('shows cumulative rounds and plots only newly completed rounds each week', () => {
  const result = getWeeklyClosureData(summary);
  expect(result.value).toBe('9');
  expect(result.trend).toEqual({ periods: [week, next], values: [8, 0] });
  expect(result.note).toBe('按北京时间周一至周日统计每周闭环的问题数。');
  expect(result.periods.map((p) => p.closeRate)).toEqual([30, 40]);
  expect(summary.periods[0].period).toBe(next);
});

it('does not substitute weekly snapshot rates when the new trend is unavailable', () => {
  for (const data of [
    { ...summary, weeklyClosures: undefined },
    { ...summary, periodsReady: false },
  ]) {
    expect(getWeeklyClosureData(data).trend.values).toEqual([]);
    expect(getWeeklyClosureData(data).value).toBe('9');
  }
});

it('distinguishes loading from a real zero', () => {
  expect(getWeeklyClosureData().value).toBe('-');
  expect(getWeeklyClosureData({ ...summary, counts: {} }).value).toBe('0');
});
