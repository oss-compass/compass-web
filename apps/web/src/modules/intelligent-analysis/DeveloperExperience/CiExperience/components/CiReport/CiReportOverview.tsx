import React, { useId, useState } from 'react';
import { DownOutlined, InfoCircleOutlined } from '@ant-design/icons';
import type { CiJourney, CiPri, CiProblem } from '../../types';
import { SeverityBadge } from '../../../../UserJourney/OverviewDashboard/Badges';
import { isCiScore } from '../../helpers';
import type { CiReportContext } from '../../reportContext';
import CiScoreDetails from '../CiScoreDetails';
import { CiScoreRuleTrigger } from '../CiScoreRules';
import { LEGACY_SCORING_VERSION } from '../../scoreVersion';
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
  metricBoard,
  problems,
}) => {
  const board = journey.boards[day];
  const scores = board?.scores;
  const scoring = context?.scoring;
  const publishedTotal = scoring ? scoring.total : scores?.total;
  const total = isCiScore(publishedTotal) ? publishedTotal : null;
  const metrics = getCiOverviewMetrics(metricBoard, context);
  const pains = uniqueProblems(problems);
  const priorities = PRIORITIES.map((priority) => ({
    priority,
    count: pains.filter((problem) => problem.pri === priority).length,
  })).filter(({ count }) => count > 0);
  const showAllProblems = useCiPainListNavigation();
  const [scoreDetailsOpen, setScoreDetailsOpen] = useState(false);
  const detailsId = useId();

  return (
    <section aria-label="报告概览">
      <h2 className="mb-3 text-base font-semibold text-slate-800">报告概览</h2>
      <div className=">lg:grid-cols-4 grid grid-cols-2 gap-3 sm:grid-cols-1">
        <div
          className={`${CARD_CLASS} ${
            scoreDetailsOpen ? 'ring-1 ring-blue-300' : ''
          }`}
        >
          <button
            type="button"
            aria-label={`综合体验评分，${total ?? '未评估'}${
              total != null ? '分' : ''
            }，查看评分说明`}
            aria-expanded={scoreDetailsOpen}
            aria-controls={detailsId}
            onClick={() => setScoreDetailsOpen((open) => !open)}
            className="flex min-w-0 flex-1 flex-col justify-center rounded text-left focus-visible:outline-blue-600"
          >
            <span className="flex items-center gap-1.5 text-sm font-medium text-slate-500">
              综合体验评分
              <DownOutlined
                aria-hidden
                className={`text-xs text-slate-400 transition-transform ${
                  scoreDetailsOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
            <OverviewValue value={total} suffix="/ 100" />
          </button>
          <div className="shrink-0 self-start">
            <CiScoreRuleTrigger
              version={
                scoring?.version ||
                scores?.scoring_version ||
                context?.caliber ||
                scores?.caliber ||
                LEGACY_SCORING_VERSION
              }
              scope="report"
              legacyRules={context?.rules}
            />
          </div>
        </div>

        {metrics.map(({ name, value }) => (
          <CiMetricPopover key={name} label={name}>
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
        <CiMetricPopover label="痛点总数">
          <button
            type="button"
            aria-label={`本报告痛点总数：${pains.length}`}
            aria-controls="ci-report-problems"
            onClick={() => {
              setScoreDetailsOpen(false);
              showAllProblems?.();
            }}
            className={`${CARD_CLASS} text-left hover:border-sky-300 focus-visible:outline-blue-600`}
          >
            <span className="flex min-w-0 flex-col justify-center">
              <span className="flex items-center gap-1.5 text-sm font-medium text-slate-500">
                痛点总数
                <InfoCircleOutlined
                  aria-hidden
                  className="shrink-0 text-xs text-slate-400"
                />
              </span>
              <OverviewValue value={pains.length} suffix="项" />
            </span>
            {priorities.length ? (
              <span className="flex shrink-0 flex-col items-end justify-center gap-1">
                {priorities.map(({ priority, count }) => (
                  <SeverityBadge
                    key={priority}
                    severity={priority}
                    count={count}
                  />
                ))}
              </span>
            ) : null}
          </button>
        </CiMetricPopover>
      </div>

      {scoreDetailsOpen ? (
        <section
          id={detailsId}
          aria-label="综合评分详情"
          className="mt-4 min-w-0 rounded-[28px] border border-slate-200/80 bg-[linear-gradient(180deg,#fbfdff_0%,#f8fbff_100%)] p-4 shadow-[0_18px_42px_rgba(15,23,42,0.06)] md:p-3"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                综合评分详情
              </h3>
              <span className="text-xs text-slate-500">{day}</span>
            </div>
            <button
              type="button"
              onClick={() => setScoreDetailsOpen(false)}
              aria-label="收起评分详情"
              className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 focus-visible:outline-blue-600"
            >
              收起{' '}
              <DownOutlined aria-hidden className="ml-1 rotate-180 text-xs" />
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            <CiScoreDetails context={context} showDimensions={false} />
          </div>
        </section>
      ) : null}
    </section>
  );
};

export default CiReportOverview;
