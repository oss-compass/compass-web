import React, { useCallback } from 'react';
import { useRouter } from 'next/router';
import { repoKeyToQuery } from './helpers';
import type { CiRepoKey } from './types';
import { useCiReportPageQuery } from './queries';
import ExperienceBackLink from '../components/ExperienceBackLink';
import CiControls from './components/CiControls';
import CiReport from './components/CiReport';
import CiDataState from './components/CiDataState';

const CiExperience: React.FC<{ org?: string }> = ({ org }) => {
  const router = useRouter();
  const supportedOrg = !org || org.toLowerCase() === 'cann';
  const requestedRepo = Array.isArray(router.query.repo)
    ? router.query.repo[0]
    : router.query.repo;
  const hasRequestedRepo = requestedRepo !== undefined;
  const requestedDay =
    typeof router.query.day === 'string' ? router.query.day : undefined;
  const requestedWeek =
    typeof router.query.week === 'string' ? router.query.week : undefined;
  const reportQuery = useCiReportPageQuery(
    requestedRepo,
    requestedWeek ? `week:${requestedWeek}` : requestedDay || undefined,
    router.isReady && supportedOrg
  );
  const catalog = reportQuery.data?.catalog;
  const availableRepo = catalog?.some(
    (entry) => entry.repo === reportQuery.data?.repo
  )
    ? reportQuery.data!.repo
    : null;
  const data = reportQuery.data?.dataset;
  const journey = reportQuery.data?.journey;
  const day = reportQuery.data?.selected_day ?? '';
  const week = reportQuery.data?.selected_week;

  const handleRepoChange = useCallback(
    (next: CiRepoKey) => {
      void router.push(
        {
          pathname: router.pathname,
          query: {
            ...router.query,
            day: undefined,
            week: undefined,
            repo: repoKeyToQuery(next),
          },
        },
        undefined,
        { shallow: true }
      );
    },
    [router]
  );

  const handleDayChange = useCallback(
    (next: string) => {
      void router.push(
        {
          pathname: router.pathname,
          query: {
            ...router.query,
            day: next.startsWith('week:') ? undefined : next,
            week: next.startsWith('week:')
              ? next.slice('week:'.length)
              : undefined,
          },
        },
        undefined,
        { shallow: true }
      );
    },
    [router]
  );

  const error = supportedOrg ? reportQuery.error : null;
  const loading = supportedOrg && (!router.isReady || reportQuery.isLoading);
  const unavailable = !supportedOrg || !availableRepo;

  return (
    <div className="min-h-full bg-[linear-gradient(180deg,#f8fbff_0%,#eef3fb_100%)]">
      <div className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ExperienceBackLink org={org} module="ci" />
          {catalog && data && availableRepo ? (
            <CiControls
              repo={availableRepo}
              catalog={catalog}
              onRepoChange={handleRepoChange}
              day={week ? `week:${week.week_start}` : day}
              days={reportQuery.data!.available_days}
              weeks={reportQuery.data!.available_weeks}
              onDayChange={handleDayChange}
            />
          ) : null}
        </div>
        {loading || error || unavailable || !data || !journey || !day ? (
          <CiDataState
            loading={loading}
            error={error}
            emptyText={
              hasRequestedRepo && !availableRepo
                ? '该仓库暂无 CI 报告数据'
                : undefined
            }
            onRetry={() => {
              void reportQuery.refetch();
            }}
          />
        ) : (
          <CiReport
            key={JSON.stringify([
              data.org,
              availableRepo,
              data.workflow,
              day,
              Boolean(week),
            ])}
            data={data}
            context={reportQuery.data?.report_context?.boards[day]}
            journey={journey}
            repo={availableRepo!}
            day={day}
            week={week ?? undefined}
            org={data.org || org}
          />
        )}
      </div>
    </div>
  );
};

export default CiExperience;
