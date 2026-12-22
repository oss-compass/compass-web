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
import { useWeeklyMetrics } from '../useWeeklyMetrics';
import { matchesMetricWeek } from '../../weeklyMetrics';
import CiReportOverview from './CiReportOverview';
import CiJourneyPanorama from './CiJourneyPanorama';

import { CiPainTrackingProvider, CiReadOnlyPainList } from '../PainTracking';
import { type TrackingScope, uniqueProblems } from '../PainTracking/model';
import type { CiReportContext } from '../../reportContext';
import { CI_SCORING_VERSION } from '../../scoreVersion';
import { CiRepositoryProvider } from '../../repository';
import { CiRuleReviewProvider } from '../RuleReviews';

type CiReportProps = {
  journey: CiJourney;
  context?: CiReportContext;
  data: CiReportDataset;
  repo: CiRepoKey;
  day: string;
  week?: CiReportWeek;
  reportRevision?: string | null;
  onTrackingChanged?: () => void;
  org?: string;
};

const WeeklyPanorama = (
  props: React.ComponentProps<typeof CiJourneyPanorama>
) => {
  const { data } = useWeeklyMetrics();
  return (
    <CiJourneyPanorama
      {...props}
      weeklyStages={data?.stages[props.journey.projectName] ?? {}}
    />
  );
};

const CiReport: React.FC<CiReportProps> = ({
  data,
  journey,
  context,
  repo,
  day,
  week,
  reportRevision,
  onTrackingChanged,
  org,
}) => {
  const scope: TrackingScope | null =
    week && reportRevision
      ? {
          org: data.org || org || 'cann',
          repo,
          workflow: data.workflow,
          period: 'week',
          week: week.week_start,
          report_revision: reportRevision,
        }
      : null;
  const journeyBoard = journey.boards[day];
  const scoringVersion =
    context?.scoring?.version || journeyBoard?.scores?.scoring_version;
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

  const Panorama =
    matchesMetricWeek(week) &&
    !journeyBoard?.stages.some((stage) => stage.observations)
      ? WeeklyPanorama
      : CiJourneyPanorama;
  const report = (
    <div className="rounded-3xl border border-white/80 bg-white/90 p-6 shadow-[0_24px_70px_rgba(15,23,42,0.08)] md:p-4">
      <CiReportOverview
        journey={journey}
        context={context}
        day={day}
        weekly={Boolean(week)}
        metricBoard={data.boards[day]}
        problems={problems}
      />
      <div className="mt-2 border-slate-100 pt-5">
        <Panorama
          journey={journey}
          repo={repo}
          day={day}
          weekly={Boolean(week)}
          focus={journeyFocus}
          scoring={context?.scoring}
          currentScoring={scoringVersion === CI_SCORING_VERSION}
        />
      </div>
    </div>
  );

  return (
    <CiRepositoryProvider value={data.repository_url}>
      {!scope ? (
        <div className="flex flex-col gap-4">
          <CiReadOnlyPainList
            problems={problems}
            onProblemJump={handleProblemJump}
            weekly={Boolean(week)}
          >
            {report}
          </CiReadOnlyPainList>
        </div>
      ) : (
        <CiRuleReviewProvider
          key={JSON.stringify(scope)}
          repo={repo}
          day={day}
          weekly
        >
          <div className="flex flex-col gap-4">
            <CiPainTrackingProvider
              key={JSON.stringify(scope)}
              scope={scope}
              repo={repo}
              problems={problems}
              onProblemJump={handleProblemJump}
              onTrackingChanged={onTrackingChanged}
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
