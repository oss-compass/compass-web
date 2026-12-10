import React from 'react';
import dynamic from 'next/dynamic';
import DeferredReportSection from '../../../components/DeferredReportSection';
import { OverviewSectionPlaceholder } from '../../../../UserJourney/OverviewDashboard/OverviewLoadingState';
import ExperienceScoreRuleQASection from '../../../../UserJourney/OverviewDashboard/ExperienceScoreRuleQASection';
import { useRouter } from 'next/router';
import { Alert, Button, Skeleton, Tooltip, Typography } from 'antd';
import type { CiRepoKey } from '../../types';
import type {
  CiOverviewDataset,
  CiOverviewJourney,
  CiReportWeek,
} from '../../api';
import type { CiPainOverview } from '../../overviewApi';
import { EmptyState } from '../shared';
import {
  CloseRateSparkline,
  hasSparklineTrend,
} from '../../../../UserJourney/OverviewDashboard/CloseRateTrendChart';
import {
  computeCommunityOverview,
  painReportsMatch,
  type CiTrendItem,
} from './communityMetrics';
import CiScoreInsights from './CiScoreInsights';
import {
  REPAIR_RATE_NOTE,
  WEEKLY_REPAIR_RATE_NOTE,
} from './statusPresentation';
import {
  CiBusinessScoreBadge,
  CiScoreRulePanel,
  CiScoreRuleTrigger,
} from '../CiScoreRules';
import { CI_SCORING_VERSION } from '../../scoreVersion';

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
  reportWeeks?: Record<CiRepoKey, CiReportWeek>;
  painData?: CiPainOverview;
  painLoading?: boolean;
  painError?: boolean;
  onRetryPain: () => void;
  headerAction?: React.ReactNode;
};

const CiOverview: React.FC<CiOverviewProps> = ({
  data,
  journeys,
  reportWeeks,
  painData,
  painLoading,
  painError,
  onRetryPain,
  headerAction,
}) => {
  const router = useRouter();
  const weekly = reportWeeks !== undefined;
  const captureMode = ['1', 'true'].includes(
    String(router.query.captureMode ?? '')
  );
  const eagerSections =
    captureMode ||
    ['1', 'true'].includes(String(router.query.expandAllTeams ?? ''));
  const m = React.useMemo(
    () =>
      computeCommunityOverview(
        data,
        journeys,
        painError ? undefined : painData,
        CI_SCORING_VERSION
      ),
    [data, journeys, painData, painError]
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
        { repo, ...(day ? { [weekly ? 'week' : 'day']: day } : {}) }
      )}`,
    [orgSeg, weekly]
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
          <EmptyState>
            {weekly ? '暂无已发布周报' : '暂无 CI 总览数据'}
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="overview-bottom-row ci-score-cards">
            {m.kpis.map((kpi) => (
              <div key={kpi.label} className="bottom-metric">
                <div className="bm-label inline-flex flex-wrap items-center justify-center gap-1">
                  <Tooltip
                    title={
                      kpi.label === '闭环率'
                        ? weekly
                          ? WEEKLY_REPAIR_RATE_NOTE
                          : REPAIR_RATE_NOTE
                        : undefined
                    }
                  >
                    <span>{kpi.label}</span>
                  </Tooltip>
                  {kpi.label === '综合体验评分' ? (
                    <>
                      <CiBusinessScoreBadge />
                      <CiScoreRuleTrigger weekly={weekly} />
                    </>
                  ) : null}
                </div>
                <div className="bm-value">
                  <span className="bm-value-main">{kpi.value}</span>
                  {kpi.unit && (
                    <span className="bm-value-suffix">{kpi.unit}</span>
                  )}
                  {!weekly &&
                    kpi.trend &&
                    hasSparklineTrend(kpi.trend.values) && (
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
                <CiPainProgress
                  issues={m.topIssues}
                  reportHref={reportHref}
                  weekly={weekly}
                />
                <DeferredReportSection
                  className="min-w-0 space-y-4"
                  anchorId="ci-overview-frequent-pains"
                  eager={eagerSections}
                  placeholder={<OverviewSectionPlaceholder />}
                >
                  <CiFrequentPainSection
                    issues={
                      weekly
                        ? m.topIssues.filter(
                            (issue) => issue.detected !== false
                          )
                        : m.topIssues
                    }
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
                    ? '报告周期已变化，请刷新以保持评分与痛点同源。'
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
      {(!weekly || m.hasData) && (
        <DeferredReportSection
          className="min-w-0 space-y-4"
          anchorId="ci-overview-repositories"
          eager={eagerSections}
          placeholder={<OverviewSectionPlaceholder minHeight={640} />}
        >
          <CiRepoProgressSection
            org={
              typeof router.query.org === 'string'
                ? router.query.org
                : undefined
            }
            repos={m.repos}
            issues={trackingReady ? m.topIssues : []}
            trackingReady={trackingReady}
            reportHref={reportHref}
            reportWeeks={reportWeeks}
          />
        </DeferredReportSection>
      )}
      {!captureMode && (
        <ExperienceScoreRuleQASection>
          <CiScoreRulePanel weekly={weekly} version={CI_SCORING_VERSION} />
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
