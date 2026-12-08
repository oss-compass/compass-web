import React, { useCallback } from 'react';
import { useRouter } from 'next/router';
import type { CiReportPageResponse } from './api';
import { repoKeyToQuery } from './helpers';
import type { CiRepoKey } from './types';
import { useCiReportPageQuery } from './queries';
import ExperienceBackLink from '../components/ExperienceBackLink';
import CiControls, { type CiReportPeriod } from './components/CiControls';
import CiReport from './components/CiReport';
import CiDataState from './components/CiDataState';

const getDateSelection = (
  report: CiReportPageResponse | undefined,
  requestedPeriod: string | string[] | undefined
) => {
  const loadedPeriod =
    report?.selected_period ?? (report?.selected_week ? 'week' : 'day');
  const period: CiReportPeriod =
    requestedPeriod === 'week' || requestedPeriod === 'day'
      ? requestedPeriod
      : loadedPeriod;
  const options = {
    day: (report?.available_days ?? []).map((date) => ({
      value: date,
      label: date,
    })),
    week: (report?.available_weeks ?? []).map(({ week_start, week_end }) => ({
      value: week_start,
      label: `${week_start} 至 ${week_end}`,
    })),
  };
  for (const dates of Object.values(options)) {
    dates.sort((left, right) => right.value.localeCompare(left.value));
  }
  const date = period === loadedPeriod ? report?.selected_day : undefined;
  const dates = options[period];
  const reportName = period === 'week' ? '周报' : '日报';
  const emptyText = `${dates.length ? '所选日期' : '该仓库'}暂无${reportName}`;
  return { period, date, dates, options, emptyText };
};

const readReportRoute = (query: ReturnType<typeof useRouter>['query']) => {
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const repo = first(query.repo);
  const day = first(query.day);
  const week = first(query.week);
  const period = week ? 'week' : day || query.period === 'day' ? 'day' : 'week';
  return { repo, period, request: week ? `week:${week}` : day || period };
};

const CiExperience: React.FC<{ org?: string }> = ({ org }) => {
  const router = useRouter();
  const supportedOrg = !org || org.toLowerCase() === 'cann';
  const route = readReportRoute(router.query);
  const requestedRepo = route.repo;
  const hasRequestedRepo = requestedRepo !== undefined;
  const reportQuery = useCiReportPageQuery(
    requestedRepo,
    route.request,
    router.isReady && supportedOrg
  );
  const report = reportQuery.data;
  const catalog = report?.catalog;
  const repo = report?.repo;
  const availableRepo = catalog?.some((entry) => entry.repo === repo)
    ? repo
    : null;
  const data = report?.dataset;
  const journey = report?.journey;
  const week = report?.selected_week;
  const {
    period,
    date: selectedDate,
    dates,
    options: dateOptions,
    emptyText: periodEmptyText,
  } = getDateSelection(report, route.period);

  const handleRepoChange = useCallback(
    (next: CiRepoKey) => {
      void router.push(
        {
          pathname: router.pathname,
          query: {
            ...router.query,
            day: undefined,
            week: undefined,
            period: undefined,
            repo: repoKeyToQuery(next),
          },
        },
        undefined,
        { shallow: true }
      );
    },
    [router]
  );

  const selectReport = useCallback(
    (nextPeriod: CiReportPeriod, nextDate?: string) => {
      void router.push(
        {
          pathname: router.pathname,
          query: {
            ...router.query,
            repo:
              requestedRepo ??
              (availableRepo ? repoKeyToQuery(availableRepo) : undefined),
            day: nextPeriod === 'day' ? nextDate : undefined,
            week: nextPeriod === 'week' ? nextDate : undefined,
            period: nextDate ? undefined : nextPeriod,
          },
        },
        undefined,
        { shallow: true }
      );
    },
    [router, requestedRepo, availableRepo]
  );

  const error = supportedOrg ? reportQuery.error : null;
  const loading = supportedOrg && (!router.isReady || reportQuery.isLoading);
  const unavailable =
    !supportedOrg || !availableRepo || !data || !journey || !selectedDate;
  const emptyText =
    hasRequestedRepo && !availableRepo
      ? '该仓库暂无 CI 报告数据'
      : availableRepo && !selectedDate
      ? periodEmptyText
      : undefined;

  return (
    <div className="min-h-full bg-[linear-gradient(180deg,#f8fbff_0%,#eef3fb_100%)]">
      <div className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ExperienceBackLink org={org} module="ci" />
          {catalog && availableRepo ? (
            <CiControls
              repo={availableRepo}
              catalog={catalog}
              onRepoChange={handleRepoChange}
              period={period}
              onPeriodChange={(next) =>
                selectReport(next, dateOptions[next][0]?.value)
              }
              date={selectedDate ?? undefined}
              dates={dates}
              onDateChange={(next) => selectReport(period, next)}
            />
          ) : null}
        </div>
        {loading || error || unavailable ? (
          <CiDataState
            loading={loading}
            error={error}
            emptyText={emptyText}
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
              selectedDate,
              Boolean(week),
            ])}
            data={data}
            context={report?.report_context?.boards[selectedDate]}
            journey={journey}
            repo={availableRepo}
            day={selectedDate}
            week={week ?? undefined}
            reportRevision={
              report?.can_manage_pains ? report.report_revision : undefined
            }
            onTrackingChanged={reportQuery.refreshAfterTracking}
            org={data.org || org}
          />
        )}
      </div>
    </div>
  );
};

export default CiExperience;
