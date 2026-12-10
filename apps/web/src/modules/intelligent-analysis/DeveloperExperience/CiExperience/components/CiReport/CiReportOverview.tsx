import React from 'react';
import { InfoCircleOutlined } from '@ant-design/icons';
import type { CiJourney, CiPri, CiProblem } from '../../types';
import { SeverityBadge } from '../../../../UserJourney/OverviewDashboard/Badges';
import { isCiScore } from '../../helpers';
import type { CiReportContext } from '../../reportContext';
import { CiBusinessScoreBadge, CiScoreRuleTrigger } from '../CiScoreRules';
import { CI_SCORING_VERSION } from '../../scoreVersion';
import CiMetricPopover from '../CiMetricPopover';
import { useCiPainListNavigation } from '../PainTracking';
import { uniqueProblems } from '../PainTracking/model';
import { ValText } from '../shared';
import {
  getCiOverviewMetrics,
  type CiOverviewMetricBoard,
} from './overviewMetrics';

type CiReportOverviewProps = {
  journey: CiJourney;
  context?: CiReportContext;
  day: string;
  weekly?: boolean;
  metricBoard?: CiOverviewMetricBoard;
  problems: CiProblem[];
};

const PRIORITIES: CiPri[] = ['P0', 'P1', 'P2'];
const CARD_CLASS =
  'flex min-w-0 items-stretch justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 shadow-[0_12px_32px_rgba(15,23,42,0.05)]';

const OverviewValue: React.FC<{
  value: number | null | undefined;
  suffix: string;
}> = ({ value, suffix }) => (
  <span className="mt-3 flex items-baseline gap-1.5">
    <span
      className={`font-semibold tabular-nums leading-none text-slate-900 ${
        value == null ? 'text-base' : 'text-2xl'
      }`}
    >
      {value ?? '未评估'}
    </span>
    {value != null ? (
      <span className="text-sm font-medium text-slate-500">{suffix}</span>
    ) : null}
  </span>
);

const CiReportOverview: React.FC<CiReportOverviewProps> = ({
  journey,
  context,
  day,
  weekly,
  metricBoard,
  problems,
}) => {
  const board = journey.boards[day];
  const scores = board?.scores;
  const scoring = context?.scoring;
  const scoringVersion =
    scoring?.version || scores?.scoring_version || undefined;
  const publishedTotal = scoring ? scoring.total : scores?.total;
  const total =
    scoringVersion === CI_SCORING_VERSION && isCiScore(publishedTotal)
      ? publishedTotal
      : null;
  const metrics = getCiOverviewMetrics(metricBoard, context);
  const pains = uniqueProblems(problems);
  const priorities = PRIORITIES.map((priority) => ({
    priority,
    count: pains.filter((problem) => problem.pri === priority).length,
  })).filter(({ count }) => count > 0);
  const showProblems = useCiPainListNavigation();

  return (
    <section aria-label="报告概览">
      <h2 className="mb-3 text-base font-semibold text-slate-800">报告概览</h2>
      <div className=">lg:grid-cols-4 grid grid-cols-2 gap-3 sm:grid-cols-1">
        <div role="group" aria-label="综合体验评分" className={CARD_CLASS}>
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-medium text-slate-500">
                综合体验评分
              </span>
              <CiBusinessScoreBadge />
            </div>
            <OverviewValue value={total} suffix="/ 100" />
          </div>
          <div className="shrink-0 self-start">
            <CiScoreRuleTrigger weekly={weekly} />
          </div>
        </div>

        {metrics.map(({ name, value }) => (
          <CiMetricPopover key={name} label={name} weekly={weekly}>
            <div
              role="group"
              aria-label={name}
              tabIndex={0}
              className={`${CARD_CLASS} cursor-help hover:border-sky-300 focus-visible:outline-blue-600`}
            >
              <div className="flex min-w-0 flex-col justify-center">
                <span className="text-sm font-medium text-slate-500">
                  {name}
                </span>
                <ValText
                  value={value}
                  className="mt-3 text-2xl font-semibold tabular-nums leading-none text-slate-900"
                />
              </div>
              <InfoCircleOutlined
                aria-hidden
                className="shrink-0 self-start text-sm text-slate-400"
              />
            </div>
          </CiMetricPopover>
        ))}
        <div role="group" aria-label="痛点总数" className={CARD_CLASS}>
          <span className="flex min-w-0 flex-col justify-center">
            <span className="text-sm font-medium text-slate-500">痛点总数</span>
            <OverviewValue value={pains.length} suffix="项" />
          </span>
          {priorities.length ? (
            <span className="flex shrink-0 flex-col items-end justify-center gap-1">
              {priorities.map(({ priority, count }) =>
                showProblems ? (
                  <button
                    key={priority}
                    type="button"
                    aria-controls="ci-report-problems"
                    onClick={() => showProblems(priority)}
                    className="inline-flex items-center rounded-lg hover:ring-1 hover:ring-sky-400 focus-visible:outline-blue-600"
                  >
                    <SeverityBadge severity={priority} count={count} />
                  </button>
                ) : (
                  <SeverityBadge
                    key={priority}
                    severity={priority}
                    count={count}
                  />
                )
              )}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
};

export default CiReportOverview;
