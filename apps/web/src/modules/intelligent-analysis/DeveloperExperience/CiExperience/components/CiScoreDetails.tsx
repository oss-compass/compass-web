import React from 'react';
import type { CiReportContext } from '../reportContext';
import { DIM_NAME } from '../helpers';
import { getCiMetricDisplayName } from '../metricDescriptions';
import type { CiDimKey } from '../types';
import { ciScoringVersionLabel } from '../scoreVersion';

const CiScoreDetails: React.FC<{
  context?: CiReportContext;
  showDimensions?: boolean;
}> = ({ context, showDimensions = true }) => {
  if (!context)
    return <p className="text-sm text-slate-500">暂无评分口径数据</p>;
  const scoring = context.scoring;
  return (
    <div className="space-y-3 text-sm text-slate-600">
      <p>
        观测日：{context.day} · 评分版本：
        {ciScoringVersionLabel(scoring?.version || context.caliber || '未提供')}
      </p>
      {context.score_note ? <p>{context.score_note}</p> : null}
      {scoring ? (
        <div className="space-y-2">
          <p className="font-semibold text-slate-800">阶段得分汇总</p>
          <p>
            {scoring.stage_count} 个阶段参与平均 ·{' '}
            {scoring.total == null
              ? '未评估'
              : `${scoring.total} 分 · ${scoring.grade} 级`}
          </p>
          <ul className="list-inside list-disc">
            {Object.entries(scoring.stages).map(([stage, score]) => (
              <li key={stage}>
                {stage} · {score.score == null ? '未评估' : `${score.score} 分`}
              </li>
            ))}
          </ul>
          {showDimensions && context.score_dimensions.length ? (
            <p className="font-semibold text-slate-800">仓库四维诊断评分</p>
          ) : null}
        </div>
      ) : context.rules ? (
        <p className="whitespace-pre-wrap">{context.rules}</p>
      ) : (
        <p>当前报告未提供评分公式与阈值。</p>
      )}
      {showDimensions &&
        context.score_dimensions.map((dim) => (
          <div key={dim.key}>
            <p className="font-semibold">
              {DIM_NAME[dim.key as CiDimKey] || dim.key}：
              {dim.score ?? '未评估'}
            </p>
            <ul className="mt-1 list-inside list-disc">
              {dim.metrics.map((metric) => (
                <li key={metric.label}>
                  {getCiMetricDisplayName(metric.label)}：
                  {metric.score ?? '未评估'}
                  {metric.weight != null ? ` · 权重 ${metric.weight}` : ''}
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
};
export default CiScoreDetails;
