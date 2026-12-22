import {
  stageMetricDefinitions,
  type WeeklyStageMetric,
} from '../../weeklyMetrics';
import { getCiMetricDisplayName } from '../../metricDescriptions';
import type {
  CiJourneyCells,
  CiJourneyProblem,
  CiJourneyStage,
} from '../../types';
import { trackingProblemKey } from '../PainTracking/model';
import { getProblemRecommendations } from '../../helpers';

export const DIM_META: Array<{ key: keyof CiJourneyCells; label: string }> = [
  { key: 'stability', label: '稳定性' },
  { key: 'efficiency', label: '效率' },
  { key: 'interaction', label: '交互体验' },
  { key: 'cost', label: '成本' },
];

export const getStageProblems = (stage: CiJourneyStage): CiJourneyProblem[] =>
  Array.from(
    new Map(
      (stage.problems ?? []).map((problem) => [
        trackingProblemKey(problem),
        problem,
      ])
    ).values()
  );

type MetricSide = '平台侧' | '业务侧';

// 旧报告没有新版指标定义。标签表示治理归属，不改变全车道失败率等原始统计口径。
const legacyMetricSide = (
  stage: string,
  name: string,
  dimension: keyof CiJourneyCells,
  owner?: string
): MetricSide => {
  if (stage === '构建准备') return '平台侧';
  if (owner?.match(/业务|项目/)) return '业务侧';
  if (owner?.match(/平台|基建|基础设施/)) return '平台侧';
  if (/重试再失败|失败修复|代码失败|真实用例/.test(name)) return '业务侧';
  if (
    /平台|基建|触发失败|确认时延|重复执行|浪费机时|告知率|告知覆盖率/.test(name)
  )
    return '平台侧';
  return dimension === 'efficiency' ? '业务侧' : '平台侧';
};

export type StageObservation = {
  side?: MetricSide;
  detail?: string;
  name: string;
  value: string;
  dimensions: string[];
};

// 指标映射与观测周期独立。只接受同阶段、同口径的值，不把旧的全车道失败率或耗时当作新指标。
export const reportStageMetrics = (
  stage: CiJourneyStage,
  snapshot?: WeeklyStageMetric[]
): WeeklyStageMetric[] | undefined => {
  const definitions = stageMetricDefinitions(stage.seg);
  if (!definitions.length) return undefined;
  const observations = stage.observations;
  if (observations) {
    return definitions.map(({ id, name, detail }) => {
      const row = observations.find((item) => item.metric_id === id);
      const value =
        row?.value == null
          ? '本期暂无数据'
          : row.unit === '%'
          ? row.value.toFixed(2) + '%'
          : row.value + ' min';
      return { name, detail, value };
    });
  }
  const values = new Map<string, string>();
  for (const { key } of DIM_META) {
    const cell = stage.cells?.[key];
    if (!cell?.name || cell.fallback) continue;
    const value = cell.disp?.trim();
    if (value && !['—', '-', 'N/A', '本次未评估'].includes(value)) {
      values.set(getCiMetricDisplayName(cell.name.trim()), value);
    }
  }
  return definitions.map(({ name, detail }) => {
    const row = snapshot?.find((item) => item.name === name);
    return {
      name,
      detail: row?.detail ?? detail,
      value: row?.value ?? values.get(name) ?? '本期暂无数据',
    };
  });
};

/** 历史阶段的同一指标跨维度复用时合并，零值仍是有效观测。 */
export const getStageObservations = (
  stage: CiJourneyStage & { weeklyMetrics?: WeeklyStageMetric[] }
): StageObservation[] => {
  if (stage.weeklyMetrics)
    return stage.weeklyMetrics.map((row) => ({ ...row, dimensions: [] }));
  const observations = new Map<string, StageObservation>();
  DIM_META.forEach(({ key, label }) => {
    const cell = stage.cells?.[key];
    const name = cell?.name?.trim();
    const value = cell?.disp?.trim();
    if (
      cell?.fallback ||
      !name ||
      !value ||
      ['—', '-', 'N/A', '本次未评估'].includes(value)
    )
      return;
    const observationKey = JSON.stringify([name, value]);
    const existing = observations.get(observationKey);
    if (existing) {
      existing.dimensions.push(label);
    } else {
      observations.set(observationKey, {
        name,
        value,
        dimensions: [label],
        side: legacyMetricSide(stage.seg, name, key, cell.owner),
      });
    }
  });
  return Array.from(observations.values());
};

export const getStageRecommendations = (problems: CiJourneyProblem[]) =>
  problems.flatMap(getProblemRecommendations);
