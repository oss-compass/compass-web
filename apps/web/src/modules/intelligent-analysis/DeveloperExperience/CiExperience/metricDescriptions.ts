import { weeklyMetrics, scoreScale } from './weeklyMetrics';
import definitions from './ci-metric-definitions.json';

type CiMetricDefinition = {
  name: string;
  description: string;
  calculation: string;
  aliases?: readonly string[];
  category?: string;
  side?: '平台侧' | '业务侧';
  usesOnTimeCompletionRules?: boolean;
};

const normalizeMetricLabel = (label: string) =>
  label.replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')');

// 日报按显示名称标识指标，历史日报可能使用旧名称。
const metrics: CiMetricDefinition[] = [
  ...definitions.metrics,
  ...definitions.observations,
  ...weeklyMetrics.map((metric) => ({
    ...metric,
    calculation:
      metric.calculation +
      '\n' +
      metric.scale +
      ('diagnostic' in metric ? '' : '\n' + scoreScale),
  })),
];
const metricsByLabel = new Map(
  metrics.flatMap((metric) =>
    [metric.name, ...(metric.aliases ?? [])].map(
      (label) => [normalizeMetricLabel(label), metric] as const
    )
  )
);

export const getCiMetricDefinition = (label: string) =>
  metricsByLabel.get(normalizeMetricLabel(label));

export const getCiMetricDisplayName = (label: string) =>
  getCiMetricDefinition(label)?.name ?? label;

export const getCiMetricCalculation = (metric: CiMetricDefinition) =>
  metric.usesOnTimeCompletionRules
    ? `${metric.calculation}\n${definitions.onTimeCompletionRules}`
    : metric.calculation;

export const ciMetricCommonRules = definitions.commonRules;

export const ciMetricPeriodText = (text: string, weekly: boolean) =>
  weekly
    ? text
        .replace(/截至当天的 7 天内/g, '观测周内')
        .replace(/当天|当日|自然日/g, '观测周')
    : text;
