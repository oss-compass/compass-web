import React from 'react';
import dynamic from 'next/dynamic';
import DeferredReportSection from '../../../components/DeferredReportSection';
import { OverviewSectionPlaceholder } from '../../../../UserJourney/OverviewDashboard/OverviewLoadingState';
import ExperienceScoreRuleQASection from '../../../../UserJourney/OverviewDashboard/ExperienceScoreRuleQASection';
import { useRouter } from 'next/router';
import { Alert, Button, Skeleton, Tooltip, Typography } from 'antd';
import type { CiRepoKey } from '../../types';
import type { CiOverviewDataset, CiOverviewJourney } from '../../api';
import type { CiPainOverview } from '../../overviewApi';
import { EmptyState } from '../shared';
import { CloseRateSparkline } from '../../../../UserJourney/OverviewDashboard/CloseRateTrendChart';
import {
  computeCommunityOverview,
  painReportsMatch,
  type CiTrendItem,
} from './communityMetrics';
import CiScoreInsights from './CiScoreInsights';
import { REPAIR_RATE_NOTE } from './statusPresentation';
import { CiScoreRulePanel, CiScoreRuleTrigger } from '../CiScoreRules';
import { CI_SCORING_VERSION, ciScoringVersionLabel } from '../../scoreVersion';

const CiTrendModal = dynamic(() => import('./CiTrendModal'));
const CiRepoProgressSection = dynamic(() => import('./CiRepoProgressSection'), {
  loading: () => <OverviewSectionPlaceholder minHeight={640} />,
});
const CiPainProgress = dynamic(() => import('./CiPainProgress'), {
  loading: () => <OverviewSectionPlaceholder />,
});
const CiFrequentPainSection = dynamic(() => import('./CiFrequentPainSection'), {
  loading: () => <OverviewSectionPlaceholder />,
});

type CiOverviewProps = {
  data: Record<CiRepoKey, CiOverviewDataset>;
  journeys: Partial<Record<CiRepoKey, CiOverviewJourney>>;
  painData?: CiPainOverview;
  painLoading?: boolean;
  painError?: boolean;
  onRetryPain: () => void;
  headerAction?: React.ReactNode;
};

const CiOverview: React.FC<CiOverviewProps> = ({
  data,
  journeys,
  painData,
  painLoading,
  painError,
  onRetryPain,
  headerAction,
}) => {
  const router = useRouter();
  const captureMode = ['1', 'true'].includes(
    String(router.query.captureMode ?? '')
  );
  const eagerSections =
    captureMode ||
    ['1', 'true'].includes(String(router.query.expandAllTeams ?? ''));
  const [scoringVersion, setScoringVersion] = React.useState<string>();
  const m = React.useMemo(
    () =>
      computeCommunityOverview(
        data,
        journeys,
        painError ? undefined : painData,
        scoringVersion
      ),
    [data, journeys, painData, painError, scoringVersion]
  );
  const [trendModal, setTrendModal] = React.useState<CiTrendItem | null>(null);
  const trackingReady =
    !painError && !!painData && painReportsMatch(m.repos, painData);
  const orgSeg =
    typeof router.query.org === 'string'
      ? `/${encodeURIComponent(router.query.org)}`
      : '';
  const reportHref = React.useCallback(
    (repo: string, day?: string) =>
      `/intelligent-analysis${orgSeg}/experience/ci-experience?${new URLSearchParams(
        { repo, ...(day ? { day } : {}) }
      )}`,
    [orgSeg]
  );
  return (
    <div className="ci-community-overview space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={4} className="oj-section-title">
          总览信息
        </Typography.Title>
        {headerAction && (
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500">
            {headerAction}
          </div>
        )}
      </div>
      {!m.hasData ? (
        <div className="section-card">
          <EmptyState>暂无 CI 总览数据</EmptyState>
        </div>
      ) : (
        <>
          <div className="overview-bottom-row ci-score-cards">
            {m.kpis.map((kpi) => (
              <div key={kpi.label} className="bottom-metric">
                <div className="bm-label inline-flex items-center justify-center gap-1">
                  <Tooltip
                    title={
                      kpi.label === '闭环率' ? REPAIR_RATE_NOTE : undefined
                    }
                  >
                    <span>{kpi.label}</span>
                  </Tooltip>
                  {kpi.label === '综合体验评分' ? (
                    <CiScoreRuleTrigger
                      version={m.scoringVersion}
                      scope="overview"
                    />
                  ) : null}
                </div>
                <div className="bm-value">
                  <span className="bm-value-main">{kpi.value}</span>
                  {kpi.unit && (
                    <span className="bm-value-suffix">{kpi.unit}</span>
                  )}
                  {kpi.trend && (
                    <button
                      type="button"
                      className="bm-trend-sparkline"
                      aria-label={`查看${kpi.label}趋势`}
                      onClick={() => setTrendModal(kpi.trend ?? null)}
                    >
                      <CloseRateSparkline
                        values={kpi.trend.values}
                        width={52}
                        height={26}
                        minValue={0}
                        maxValue={100}
                      />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {/* {m.scoringVersions.length > 1 ? (
            <div className="flex justify-end gap-2 text-sm text-slate-600">
              <label
                htmlFor="ci-overview-scoring-version"
                className="self-center"
              >
                评分口径
              </label>
              <select
                id="ci-overview-scoring-version"
                value={m.scoringVersion}
                onChange={(event) => {
                  setScoringVersion(event.target.value);
                  setTrendModal(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1"
              >
                {m.scoringVersions.map((version) => (
                  <option key={version} value={version}>
                    {ciScoringVersionLabel(version)}
                  </option>
                ))}
              </select>
            </div>
          ) : null} */}
          <CiScoreInsights
            repos={m.repos}
            overallScore={m.overallScore}
            reportHref={reportHref}
          />
          <DeferredReportSection
            className="min-w-0 space-y-4"
            anchorId="ci-overview-pain-progress"
            eager={eagerSections}
            placeholder={<OverviewSectionPlaceholder />}
          >
            {trackingReady ? (
              <>
                <CiPainProgress issues={m.topIssues} reportHref={reportHref} />
                <DeferredReportSection
                  className="min-w-0 space-y-4"
                  anchorId="ci-overview-frequent-pains"
                  eager={eagerSections}
                  placeholder={<OverviewSectionPlaceholder />}
                >
                  <CiFrequentPainSection
                    issues={m.topIssues}
                    reportHref={reportHref}
                  />
                </DeferredReportSection>
              </>
            ) : painLoading ? (
              <section className="section-card">
                <Skeleton
                  active
                  paragraph={{ rows: 3 }}
                  title={{ width: '20%' }}
                />
              </section>
            ) : (
              <Alert
                type="warning"
                showIcon
                message="痛点处理状态暂不可用"
                description={
                  painData && !painError
                    ? '报告日期已变化，请刷新以保持评分与痛点同源。'
                    : undefined
                }
                action={
                  <Button size="small" onClick={onRetryPain}>
                    重试
                  </Button>
                }
              />
            )}
          </DeferredReportSection>
          <DeferredReportSection
            className="min-w-0 space-y-4"
            anchorId="ci-overview-repositories"
            eager={eagerSections}
            placeholder={<OverviewSectionPlaceholder minHeight={640} />}
          >
            <CiRepoProgressSection
              repos={m.repos}
              issues={trackingReady ? m.topIssues : []}
              trackingReady={trackingReady}
              reportHref={reportHref}
            />
          </DeferredReportSection>
          {trendModal && (
            <CiTrendModal
              open={!!trendModal}
              trend={trendModal}
              days={m.days}
              onClose={() => setTrendModal(null)}
            />
          )}
        </>
      )}
      {!captureMode && (
        <ExperienceScoreRuleQASection>
          <CiScoreRulePanel
            version={
              m.scoringVersions.length ? m.scoringVersion : CI_SCORING_VERSION
            }
            scope="overview"
          />
        </ExperienceScoreRuleQASection>
      )}
      <style jsx global>{`
        .ci-community-overview .ci-score-cards {
          grid-template-columns: repeat(4, minmax(0, 1fr));
        }
        @media (max-width: 767px) {
          .ci-community-overview .ci-score-cards {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }
        }
      `}</style>
    </div>
  );
};
export default CiOverview;
