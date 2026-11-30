import { fmt } from '../../helpers';
import { getCiMetricDisplayName } from '../../metricDescriptions';
import type { CiReportContext } from '../../reportContext';
import type { CiBoard, CiVal } from '../../types';

const OVERVIEW_METRIC_NAMES = [
  '流水线挂死数',
  'PR 转绿时长',
  '无效机时占比',
] as const;

export type CiOverviewMetricBoard = Pick<CiBoard, 'metrics' | 'dims'>;

type OverviewMetricName = (typeof OVERVIEW_METRIC_NAMES)[number];
type ReportMetric = {
  label: string;
  value: CiVal | string | number | null;
};

const legacyGreenTimeLabel =
  /^PR\s*转绿时长\s*中位\s*\/\s*90\s*分位\s*[（(]滚动\s*7\s*日[）)]$/;

const readMetricValue = (
  name: OverviewMetricName,
  { label, value }: ReportMetric
): CiVal | undefined => {
  const combinedGreenTime =
    name === 'PR 转绿时长' && legacyGreenTimeLabel.test(label.trim());
  if (!combinedGreenTime && getCiMetricDisplayName(label) !== name) return;

  const { text, demo } = fmt(value);
  const raw = combinedGreenTime ? text?.split('/')[1]?.trim() : text?.trim();
  if (!raw || ['—', '-', 'N/A', '本次未评估'].includes(raw)) return;

  if (name === '流水线挂死数') {
    const count = raw.match(/^(\d[\d,]*)\s*[起次]?$/)?.[1];
    return count ? { v: `${count} 起`, demo } : undefined;
  }
  if (name === '无效机时占比') {
    const percentage =
      raw.match(/^\d+(?:\.\d+)?\s*[%％]$/)?.[0] ??
      raw.match(/[（(]\s*(\d+(?:\.\d+)?\s*[%％])\s*[）)]$/)?.[1];
    return percentage
      ? { v: percentage.replace(/\s+/g, '').replace('％', '%'), demo }
      : undefined;
  }

  return { v: raw, demo };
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
