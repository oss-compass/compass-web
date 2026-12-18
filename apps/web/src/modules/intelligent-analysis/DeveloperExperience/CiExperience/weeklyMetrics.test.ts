import {
  matchesMetricWeek,
  metricWeek,
  stageMetricDefinitions,
} from './weeklyMetrics';
import source from './rawdata/metrics_full_2026-11-30.json';

it('distinguishes the snapshot week from daily and other weekly reports', () => {
  expect(matchesMetricWeek()).toBe(false);
  expect(matchesMetricWeek(metricWeek)).toBe(true);
  expect(matchesMetricWeek({ ...metricWeek, week_end: '2026-12-05' })).toBe(
    false
  );
});

it('uses the documented stage mapping even when the report has no matching snapshot', () => {
  for (const [stage, sides] of Object.entries(source.五阶段指标映射)) {
    const expected = [...sides['平台/基建侧'], ...sides.项目侧].map((name) =>
      name
        .replace('项目侧', '业务侧')
        .replace(/门禁与构建效率（.*）/, '门禁与构建效率')
    );
    expect(stageMetricDefinitions(stage).map((metric) => metric.name)).toEqual(
      expected
    );
  }
});
