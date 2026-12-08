import React, { useCallback, useMemo } from 'react';
import { useRouter } from 'next/router';
import { Typography } from 'antd';
import { useCiDatasetsQuery } from '../queries';
import CiDataState from './CiDataState';
import dynamic from 'next/dynamic';
import { OverviewSectionPlaceholder } from '../../../UserJourney/OverviewDashboard/OverviewLoadingState';
import CiOverview from './CiOverview';
import CiViewTabs, { type CiView } from './CiViewTabs';
import useCannEmbedReachability from './useCannEmbedReachability';

const CiEmbeddedReport = dynamic(() => import('./CiEmbeddedReport'), {
  loading: () => <OverviewSectionPlaceholder minHeight={560} />,
});

/** 社区工程总览入口：负责内网页签探测及总览/第三方报告切换。 */
const CiOverviewPanel: React.FC<{ org?: string }> = ({ org }) => {
  const supportedOrg = !org || org.toLowerCase() === 'cann';
  const router = useRouter();
  const canAccessCannEmbed = useCannEmbedReachability();
  const forceEmbedEntry = useMemo(() => {
    const raw = router.query.ciEmbedDebug;
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value === '1' || value === 'true';
  }, [router.query.ciEmbedDebug]);
  const showEmbedEntry = forceEmbedEntry || canAccessCannEmbed;
  const activeView = useMemo<CiView>(() => {
    const raw = router.query.ciView;
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value === 'embedded-report' ? 'embedded-report' : 'overview';
  }, [router.query.ciView]);

  const handleViewChange = useCallback(
    (view: CiView) => {
      const nextQuery = { ...router.query };
      if (view === 'overview') {
        delete nextQuery.ciView;
      } else {
        nextQuery.ciView = view;
      }
      void router.replace(
        { pathname: router.pathname, query: nextQuery },
        undefined,
        { shallow: true }
      );
    },
    [router]
  );

  const query = useCiDatasetsQuery(
    supportedOrg && (!showEmbedEntry || activeView === 'overview'),
    { reuseFreshData: true }
  );

  if (!supportedOrg) return <CiDataState />;

  if (!showEmbedEntry || activeView === 'overview') {
    if (!query.data || query.isError) {
      return (
        <CiDataState
          loading={query.isLoading}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      );
    }
    return (
      <div className="detail-panel-content">
        <CiOverview
          data={query.data.datasets}
          journeys={query.data.journeys}
          reportWeeks={Object.fromEntries(
            query.data.catalog.map(({ repo, week_start, week_end }) => [
              repo,
              { week_start, week_end },
            ])
          )}
          painData={query.data.pain_overview ?? undefined}
          painLoading={query.isFetching}
          painError={!query.data.pain_overview}
          onRetryPain={() => {
            void query.refetch();
          }}
          headerAction={
            showEmbedEntry ? (
              <CiViewTabs active={activeView} onChange={handleViewChange} />
            ) : null
          }
        />
      </div>
    );
  }

  return (
    <div className="ci-embed-panel">
      <div className="detail-panel-content ci-embed-panel-header">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Typography.Title level={4} className="oj-section-title">
            工具链评估报告
          </Typography.Title>
          <CiViewTabs active={activeView} onChange={handleViewChange} />
        </div>
      </div>
      <CiEmbeddedReport />
    </div>
  );
};

export default CiOverviewPanel;
