import { fmt } from '../../helpers';
import { getCiMetricDisplayName } from '../../metricDescriptions';
import type { CiReportContext } from '../../reportContext';
import type { CiBoard, CiVal } from '../../types';

const OVERVIEW_METRIC_NAMES = ['平台失败率', '整体按时完成率'] as const;

export type CiOverviewMetricBoard = Pick<CiBoard, 'metrics' | 'dims'>;

type OverviewMetricName = (typeof OVERVIEW_METRIC_NAMES)[number];
type ReportMetric = {
  label: string;
  value: CiVal | string | number | null;
};

const readMetricValue = (
  name: OverviewMetricName,
  { label, value }: ReportMetric
): CiVal | undefined => {
  // 历史阶段卡片也使用「平台失败率」文案，总览只取整条流水线口径。
  if (/^(段|阶段)失败率/.test(label.trim())) return;
  if (getCiMetricDisplayName(label) !== name) return;
  const { text, demo } = fmt(value);
  // 历史日报会在百分比后附上样本数，例如 94.1%(95/101)。
  const percentage = text
    ?.trim()
    .match(
      /^(\d+(?:\.\d+)?)\s*[%％](?:\s*[（(]\s*\d+\s*\/\s*\d+\s*[）)])?$/
    )?.[1];
  return percentage ? { v: `${percentage}%`, demo } : undefined;
};

export const getCiOverviewMetrics = (
  board?: CiOverviewMetricBoard,
  context?: CiReportContext
) => {
  const reportMetrics: ReportMetric[] = [
    ...Object.values(board?.metrics ?? {}).flatMap((rows) =>
      rows.map(({ label, cur }) => ({ label, value: cur }))
    ),
    ...(context?.metrics ?? []),
    ...(board?.dims ?? []).flatMap(({ vals }) =>
      (vals ?? []).map(([label, value]) => ({ label, value }))
    ),
  ];
  return OVERVIEW_METRIC_NAMES.map((name) => {
    for (const metric of reportMetrics) {
      const value = readMetricValue(name, metric);
      if (value) return { name, value };
    }
    return { name, value: undefined };
  });
};
