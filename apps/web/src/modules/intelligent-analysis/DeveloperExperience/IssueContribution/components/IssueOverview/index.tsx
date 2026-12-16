import { formatScore } from '../../presentation';
import React from 'react';
import dynamic from 'next/dynamic';
import DeferredReportSection from '../../../components/DeferredReportSection';
import { OverviewSectionPlaceholder } from '../../../../UserJourney/OverviewDashboard/OverviewLoadingState';
import { useIssueOverviewSummaryQuery } from './useIssueOverviewSummaryQuery';
import { useIssueCaptureReady } from './useIssueCaptureReady';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { Alert, Empty, Skeleton, Typography } from 'antd';
import { RightOutlined } from '@ant-design/icons';
import { buildIssueRepoManagementHref } from '../../../routes';
import OperationGuide from '../../../components/OperationGuide';
import IssueTrendSparkline from './IssueTrendSparkline';
import { useIssuePainSummaryQuery } from './useIssuePainSummaryQuery';
import {
  fetchIssueOverviewFrequentPains,
  fetchIssueOverviewScoreInsights,
  fetchIssueOverviewTrends,
} from '../../data';
import {
  IssueRepoRankings,
  IssueScoreDistribution,
} from './IssueScoreInsights';

import type { IssueOverviewV2Summary, IssueOverviewV2Trend } from '../../types';
import type {
  IssueTrendGranularity,
  IssueTrendModalData,
} from './IssueTrendModal';

const IssueTrendModal = dynamic(() => import('./IssueTrendModal'));
const IssueRepoProgressSection = dynamic(
  () => import('./IssueRepoProgressSection'),
  {
    loading: () => <OverviewSectionPlaceholder minHeight={640} />,
  }
);
const IssueMetricsAppendix = dynamic(() => import('./IssueMetricsAppendix'), {
  loading: () => <OverviewSectionPlaceholder />,
});
const IssuePainProgressOverview = dynamic(
  () =>
    import('./IssuePainInsights').then(
      (loaded) => loaded.IssuePainProgressOverview
    ),
  { loading: () => <OverviewSectionPlaceholder /> }
);
const IssueFrequentPainSection = dynamic(
  () =>
    import('./IssuePainInsights').then(
      (loaded) => loaded.IssueFrequentPainSection
    ),
  { loading: () => <OverviewSectionPlaceholder /> }
);

const { Title } = Typography;

type IssueOverviewProps = { org?: string };

const shortPeriod = (period: string): string => {
  const [start, end = start] = period.split('_to_');
  return end.length > 5 ? end.slice(5) : end;
};

const buildMonthlyTrend = (
  values: Array<number | null>,
  periods: string[],
  mode: 'average' | 'last'
) => {
  const grouped = new Map<string, Array<number | null>>();
  periods.forEach((period, index) => {
    const [start, end = start] = period.split('_to_');
    const month = end.slice(0, 7);
    grouped.set(month, [...(grouped.get(month) ?? []), values[index] ?? null]);
  });
  const labels = Array.from(grouped.keys()).sort();
  return {
    labels,
    values: labels.map((month) => {
      const validValues = (grouped.get(month) ?? []).filter(
        (value): value is number => value != null && Number.isFinite(value)
      );
      if (!validValues.length) return null;
      if (mode === 'last') return validValues[validValues.length - 1];
      return +(
        validValues.reduce((total, value) => total + value, 0) /
        validValues.length
      ).toFixed(1);
    }),
  };
};

const buildReportHref =
  (orgSeg: string) =>
  (community: string, period?: string, stageId?: string, painId?: string) =>
    `/intelligent-analysis${orgSeg}/experience/issue-contribution?repo=${encodeURIComponent(
      community
    )}${period ? `&period=${encodeURIComponent(period)}` : ''}${
      stageId ? `&stage=${encodeURIComponent(stageId)}` : ''
    }${painId ? `&pain=${encodeURIComponent(painId)}` : ''}`;

type Kpi = {
  label: string;
  value: string;
  trend?: IssueOverviewV2Trend;
  trendMax?: number;
  monthlyMode: 'average' | 'last';
  trendNote?: string;
};

const buildKpis = ({
  summary,
  scoreTrend,
  score90Trend,
  below80Trend,
  coverageTrend,
}: {
  summary?: IssueOverviewV2Summary;
  scoreTrend?: IssueOverviewV2Trend;
  score90Trend?: IssueOverviewV2Trend;
  below80Trend?: IssueOverviewV2Trend;
  coverageTrend?: IssueOverviewV2Trend;
}): Kpi[] => {
  return [
    {
      label: '综合体验评分',
      value: formatScore(summary?.score ?? null),
      trend: scoreTrend,
      trendMax: 100,
      monthlyMode: 'average',
    },
    {
      label: '达成 90 分以上仓数',
      value: summary ? String(summary.score90PlusRepoCount) : '-',
      trend: score90Trend,
      monthlyMode: 'last',
    },
    {
      label: '低于 80 分仓库数',
      value: summary ? String(summary.below80RepoCount) : '-',
      trend: below80Trend,
      monthlyMode: 'last',
    },
    {
      label: '覆盖仓库数',
      value: summary ? String(summary.repoCount) : '-',
      trend: coverageTrend,
      monthlyMode: 'last',
      trendNote: coverageTrend?.unknownOnlineDateRepoCount
        ? `按实际上线时间统计（北京时间）。${coverageTrend.unknownOnlineDateRepoCount} 个历史仓库缺少早期上线时间，以历史存量基线计入。`
        : '按仓库实际上线时间统计（北京时间）。',
    },
  ];
};

/** 按模块独立取数：首屏得分不再等待痛点索引，任一模块慢只影响自身。 */
const IssueOverview: React.FC<IssueOverviewProps> = ({ org }) => {
  const router = useRouter();
  const captureMode = ['1', 'true'].includes(
    String(router.query.captureMode ?? '')
  );
  const expandAllTeams = ['1', 'true'].includes(
    String(router.query.expandAllTeams ?? '')
  );
  const eagerSections = captureMode || expandAllTeams;
  const capture = useIssueCaptureReady(eagerSections);
  const [frequentReady, activateFrequent] = React.useReducer(() => true, false);
  const [rankingsReady, activateRankings] = React.useReducer(() => true, false);
  const [appendixOpen, setAppendixOpen] = React.useState(false);
  const [repoReady, setRepoReady] = React.useState(false);
  const [trendModal, setTrendModal] =
    React.useState<IssueTrendModalData | null>(null);
  const [trendGranularity, setTrendGranularity] =
    React.useState<IssueTrendGranularity>('month');
  const repoManagementHref = buildIssueRepoManagementHref({ org });

  const summaryQuery = useIssueOverviewSummaryQuery(org);
  const insightsQuery = useQuery({
    queryKey: ['issue-overview-v2-score-insights', org],
    queryFn: ({ signal }) => fetchIssueOverviewScoreInsights(org, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const painSummaryQuery = useIssuePainSummaryQuery(org);
  const frequentQuery = useQuery({
    queryKey: ['issue-overview-v2-frequent-pains', org],
    queryFn: ({ signal }) => fetchIssueOverviewFrequentPains(org, signal),
    enabled: frequentReady || eagerSections,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const scoreTrendQuery = useQuery({
    queryKey: ['issue-overview-v2-trend', org, 'score'],
    queryFn: ({ signal }) =>
      fetchIssueOverviewTrends({ org, weeks: 104, metric: 'score' }, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const score90TrendQuery = useQuery({
    queryKey: ['issue-overview-v2-trend', org, 'score90'],
    queryFn: ({ signal }) =>
      fetchIssueOverviewTrends({ org, weeks: 104, metric: 'score90' }, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const below80TrendQuery = useQuery({
    queryKey: ['issue-overview-v2-trend', org, 'below80'],
    queryFn: ({ signal }) =>
      fetchIssueOverviewTrends({ org, weeks: 104, metric: 'below80' }, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const coverageTrendQuery = useQuery({
    queryKey: ['issue-overview-v2-trend', org, 'coverage'],
    queryFn: ({ signal }) =>
      fetchIssueOverviewTrends({ org, weeks: 104, metric: 'coverage' }, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const summary = summaryQuery.data;
  const latestRepos = React.useMemo(
    () => insightsQuery.data?.repos ?? [],
    [insightsQuery.data]
  );

  // 排行榜行内趋势只批量查询上榜仓库，避免给全部仓库下发历史。
  const rankingCommunities = React.useMemo(() => {
    const scored = [...latestRepos]
      .filter((repo) => repo.idxTotal != null)
      .sort((left, right) => right.idxTotal - left.idxTotal);
    return Array.from(
      new Set(
        [...scored.slice(0, 5), ...scored.slice(-5)].map(
          (repo) => repo.community
        )
      )
    );
  }, [latestRepos]);
  const rankingTrendQuery = useQuery({
    queryKey: [
      'issue-overview-v2-trend',
      org,
      'ranking',
      rankingCommunities.join(','),
    ],
    queryFn: ({ signal }) =>
      fetchIssueOverviewTrends(
        { org, weeks: 104, repos: rankingCommunities },
        signal
      ),
    enabled: rankingCommunities.length > 0 && (rankingsReady || eagerSections),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const reposWithTrends = React.useMemo(() => {
    const trend = rankingTrendQuery.data;
    if (!trend?.repos) return latestRepos;
    return latestRepos.map((repo) => {
      const values = trend.repos?.[repo.community];
      if (!values?.length) return repo;
      const valid = values
        .map((value, index) => ({ value, period: trend.periods[index] }))
        .filter(
          (item): item is { value: number; period: string } =>
            item.value != null && Number.isFinite(item.value)
        );
      return {
        ...repo,
        idxTrend: valid.map((item) => item.value),
        idxTrendPeriods: valid.map((item) => item.period),
      };
    });
  }, [latestRepos, rankingTrendQuery.data]);

  const orgSeg =
    typeof router.query.org === 'string' ? `/${router.query.org}` : '';
  const reportHref = React.useMemo(() => buildReportHref(orgSeg), [orgSeg]);

  const summaryHeading = (
    <div className="overview-summary-title-row">
      <Title level={4} className="oj-section-title">
        总览信息
      </Title>
      <div className="overview-summary-actions !ml-auto !w-auto !justify-end">
        <OperationGuide module="issue" />
      </div>
    </div>
  );

  if (summaryQuery.isError) {
    return (
      <>
        {summaryHeading}
        <section className="flex min-h-[420px] items-center justify-center rounded-3xl border border-[rgba(var(--overview-white-rgb),0.8)] bg-[rgba(var(--overview-white-rgb),0.9)] p-6 shadow-[0_24px_70px_rgba(var(--overview-text-rgb),0.08)]">
          <Empty
            description={
              <span className="text-sm text-[var(--overview-slate)]">
                Issue 总览数据加载失败，请稍后重试
              </span>
            }
          />
        </section>
      </>
    );
  }

  if (summary && summary.repoCount === 0) {
    return (
      <>
        {summaryHeading}
        <section className="flex min-h-[420px] items-center justify-center rounded-3xl border border-[rgba(var(--overview-white-rgb),0.8)] bg-[rgba(var(--overview-white-rgb),0.9)] p-6 shadow-[0_24px_70px_rgba(var(--overview-text-rgb),0.08)]">
          <Empty
            description={
              <span className="text-sm text-[var(--overview-slate)]">
                当前组织下暂无 Issue 贡献报告数据
              </span>
            }
          />
        </section>
      </>
    );
  }

  const painSummary = painSummaryQuery.data;
  const kpis = buildKpis({
    summary,
    scoreTrend: scoreTrendQuery.data,
    score90Trend: score90TrendQuery.data,
    below80Trend: below80TrendQuery.data,
    coverageTrend: coverageTrendQuery.data,
  });

  const allReady = [
    capture.ready,
    !summaryQuery.isLoading,
    !insightsQuery.isLoading,
    !painSummaryQuery.isLoading,
    !frequentQuery.isLoading,
    !scoreTrendQuery.isLoading,
    painSummary?.periodsReady !== false,
    !score90TrendQuery.isLoading,
    !below80TrendQuery.isLoading,
    !coverageTrendQuery.isLoading,
    !summaryQuery.isError,
    !insightsQuery.isError,
    !painSummaryQuery.isError,
    !frequentQuery.isError,
    repoReady,
  ].every(Boolean);

  return (
    <>
      <span hidden data-issue-weekly-ready={allReady} />
      {summaryHeading}
      {capture.error && <Alert type="error" message={capture.error.message} />}
      <div
        className="overview-bottom-row"
        style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
      >
        {kpis.map((kpi) => {
          const isLoading = summaryQuery.isLoading;
          const values = kpi.trend?.values ?? [];
          const periods = kpi.trend?.periods ?? [];
          const monthlyTrend = kpi.trend?.monthly
            ? {
                labels: kpi.trend.monthly.periods,
                values: kpi.trend.monthly.values,
              }
            : buildMonthlyTrend(values, periods, kpi.monthlyMode);
          return (
            <div key={kpi.label} className="bottom-metric">
              <div className="bm-label">{kpi.label}</div>
              <div className="bm-value">
                {isLoading ? (
                  <Skeleton
                    active
                    title={false}
                    paragraph={{ rows: 1, width: 80 }}
                  />
                ) : (
                  <span className="bm-value-main">{kpi.value}</span>
                )}
                {values.length > 1 ? (
                  <IssueTrendSparkline
                    className="bm-trend-sparkline"
                    trend={{
                      title: `${kpi.label} · 趋势`,
                      note: kpi.trendNote,
                      subtitle:
                        kpi.label === '综合体验评分'
                          ? undefined
                          : '跨仓聚合 · 时间升序',
                      height: kpi.label === '综合体验评分' ? 340 : undefined,
                      values,
                      labels: periods.map(shortPeriod),
                      periods,
                      monthly: monthlyTrend,
                    }}
                    width={52}
                    height={26}
                    maxValue={kpi.trendMax ?? Math.max(1, ...values)}
                    granularity={trendGranularity}
                    onGranularityChange={setTrendGranularity}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {insightsQuery.isLoading ? (
        <div className="section-card">
          <Skeleton active title paragraph={{ rows: 8 }} />
        </div>
      ) : (
        <>
          <IssueScoreDistribution
            repos={latestRepos}
            reportHref={reportHref}
            overallScore={summary?.score ?? null}
          />
          <DeferredReportSection
            className="flex min-w-0 flex-col [gap:inherit]"
            anchorId="issue-overview-rankings"
            eager={eagerSections}
            onReady={activateRankings}
            placeholder={<OverviewSectionPlaceholder minHeight={420} />}
          >
            <IssueRepoRankings
              repos={reposWithTrends}
              reportHref={reportHref}
            />
          </DeferredReportSection>
        </>
      )}

      <DeferredReportSection
        className="flex min-w-0 flex-col [gap:inherit]"
        anchorId="issue-overview-pain-progress"
        enabled={!insightsQuery.isLoading}
        eager={eagerSections}
        placeholder={<OverviewSectionPlaceholder />}
      >
        {painSummaryQuery.isLoading ? (
          <div className="section-card">
            <Skeleton active title paragraph={{ rows: 6 }} />
          </div>
        ) : painSummary ? (
          <IssuePainProgressOverview
            summary={painSummary}
            reportHref={reportHref}
            org={org}
          />
        ) : (
          <div className="section-card">
            <Empty description="痛点数据加载失败，请稍后重试" />
          </div>
        )}
      </DeferredReportSection>

      <DeferredReportSection
        className="flex min-w-0 flex-col [gap:inherit]"
        anchorId="issue-overview-frequent-pains"
        enabled={!insightsQuery.isLoading}
        eager={eagerSections}
        onReady={activateFrequent}
        placeholder={<OverviewSectionPlaceholder />}
      >
        <Title level={4} className="oj-section-title">
          TOP 问题
        </Title>
        {frequentQuery.isLoading ? (
          <div className="section-card">
            <Skeleton active title={false} paragraph={{ rows: 6 }} />
          </div>
        ) : (
          <IssueFrequentPainSection
            groups={frequentQuery.data?.items ?? []}
            stageOptions={painSummary?.stageOptions ?? []}
            reportHref={reportHref}
            org={org}
          />
        )}
      </DeferredReportSection>

      <DeferredReportSection
        className="flex min-w-0 flex-col [gap:inherit]"
        anchorId="issue-overview-repositories"
        enabled={!insightsQuery.isLoading}
        eager={eagerSections}
        placeholder={<OverviewSectionPlaceholder minHeight={640} />}
      >
        <IssueRepoProgressSection
          expandAllTeams={expandAllTeams}
          org={org}
          latestRepos={latestRepos}
          repoCatalogError={insightsQuery.isError}
          stageOptions={painSummary?.stageOptions ?? []}
          reportHref={reportHref}
          repoManagementHref={repoManagementHref}
          onReadyChange={setRepoReady}
          onOpenScoreTrend={(repo) =>
            setTrendModal({
              title: `${repo.repoShort} · 得分趋势`,
              subtitle: '该仓各周综合体验指数（时间升序）',
              values: repo.idxTrend,
              labels: repo.idxTrendPeriods.map(shortPeriod),
              periods: repo.idxTrendPeriods,
            })
          }
          onOpenAggregateScoreTrend={(name, values, periods) =>
            setTrendModal({
              title: `${name} · 得分趋势`,
              subtitle: '各仓库同周期综合体验指数平均值（时间升序）',
              values,
              labels: periods.map(shortPeriod),
              periods,
            })
          }
        />
      </DeferredReportSection>

      <Title level={4} className="oj-section-title">
        附录
      </Title>
      <div className="section-card oj-qa-section">
        <div
          className="oj-qa-question-row"
          onClick={() => setAppendixOpen((value) => !value)}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setAppendixOpen((value) => !value);
            }
          }}
        >
          <RightOutlined
            className={`oj-qa-expand-icon${appendixOpen ? ' is-expanded' : ''}`}
          />
          <span className="oj-qa-q-label">Q</span>
          <span className="oj-qa-question">Issue 体验指标体系</span>
        </div>
        {appendixOpen ? (
          <div className="oj-qa-answer">
            <div className="oj-qa-a-label-row">
              <span className="oj-qa-a-label">A</span>
            </div>
            <div className="oj-qa-answer-body">
              <IssueMetricsAppendix />
            </div>
          </div>
        ) : null}
      </div>

      {trendModal && (
        <IssueTrendModal
          open={!!trendModal}
          trend={trendModal}
          onClose={() => setTrendModal(null)}
        />
      )}
    </>
  );
};

export default IssueOverview;
