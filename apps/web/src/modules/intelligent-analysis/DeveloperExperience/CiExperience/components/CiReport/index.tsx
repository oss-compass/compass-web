import React, { useState } from 'react';
import type {
  CiJourneyFocus,
  CiProblem,
  CiRepoKey,
  CiJourney,
} from '../../types';
import type { CiReportDataset, CiReportWeek } from '../../api';
import { problemKey } from '../../helpers';
import { EmptyState } from '../shared';
import CiReportOverview from './CiReportOverview';
import CiJourneyPanorama from './CiJourneyPanorama';

import { CiPainTrackingProvider } from '../PainTracking';
import { uniqueProblems } from '../PainTracking/model';
import type { CiReportContext } from '../../reportContext';
import { CiRepositoryProvider } from '../../repository';
import { CiRuleReviewProvider } from '../RuleReviews';

type CiReportProps = {
  journey: CiJourney;
  context?: CiReportContext;
  data: CiReportDataset;
  repo: CiRepoKey;
  day: string;
  week?: CiReportWeek;
  org?: string;
};

const CiReport: React.FC<CiReportProps> = ({
  data,
  journey,
  context,
  repo,
  day,
  week,
  org,
}) => {
  const scope = {
    org: data.org || org || '',
    repo,
    workflow: data.boards[day]?.tracking_workflow || data.workflow,
    day,
  };
  const journeyBoard = journey.boards[day];
  const problems = uniqueProblems([
    ...(data.boards[day]?.problems ?? []),
    ...(journeyBoard?.stages.flatMap((stage) => stage.problems) ?? []),
    ...(journeyBoard?.unsegProblems ?? []),
  ]).sort(
    (a, b) =>
      a.pri.localeCompare(b.pri) ||
      (b.impact?.prs ?? -1) - (a.impact?.prs ?? -1)
  );
  const [journeyFocus, setJourneyFocus] = useState<CiJourneyFocus | null>(null);
  const handleProblemJump = (p: CiProblem) => {
    setJourneyFocus({
      seg: p.seg || '__unseg',
      probKey: problemKey(p),
      nonce: Date.now(),
    });
  };

  if (!data.days.length) {
    return (
      <section className="overflow-hidden rounded-3xl border border-white/80 bg-white/90 p-5 shadow-[0_24px_70px_rgba(15,23,42,0.08)]">
        <h2 className="mb-3 text-base font-semibold text-slate-900">报告</h2>
        <EmptyState>该仓库数据落库中，暂无报告内容。</EmptyState>
      </section>
    );
  }

  const report = (
    <div className="rounded-3xl border border-white/80 bg-white/90 p-6 shadow-[0_24px_70px_rgba(15,23,42,0.08)] md:p-4">
      {week ? (
        <h2 className="mb-4 text-base font-semibold text-slate-900">
          周报 {week.week_start} 至 {week.week_end}
        </h2>
      ) : null}
      <CiReportOverview
        journey={journey}
        context={context}
        day={day}
        weekly={Boolean(week)}
        metricBoard={data.boards[day]}
        problems={problems}
      />
      <div className="mt-2 border-slate-100 pt-5">
        <CiJourneyPanorama
          journey={journey}
          repo={repo}
          day={day}
          weekly={Boolean(week)}
          focus={journeyFocus}
          scoring={context?.scoring}
        />
      </div>
    </div>
  );

  return (
    <CiRepositoryProvider value={data.repository_url}>
      {week ? (
        report
      ) : (
        <CiRuleReviewProvider key={`${repo}:${day}`} repo={repo} day={day}>
          <div className="flex flex-col gap-4">
            <CiPainTrackingProvider
              key={JSON.stringify(scope)}
              scope={scope}
              repo={repo}
              problems={problems}
              onProblemJump={handleProblemJump}
            >
              {report}
            </CiPainTrackingProvider>
          </div>
        </CiRuleReviewProvider>
      )}
    </CiRepositoryProvider>
  );
};

export default CiReport;
