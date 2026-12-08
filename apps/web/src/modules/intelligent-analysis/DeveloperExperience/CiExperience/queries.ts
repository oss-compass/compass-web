import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchCiCatalog,
  fetchCiDataset,
  fetchCiDatasets,
  fetchCiReportPage,
} from './api';
import type { CiRepoKey } from './types';
import {
  fetchCiCommonIssues,
  fetchCiPainOverview,
  fetchCiPainTrends,
  fetchCiRepoComparison,
  type CiRepoComparisonFilters,
} from './overviewApi';

const queryOptions = {
  staleTime: 5 * 60 * 1000,
  cacheTime: 15 * 60 * 1000,
  refetchOnWindowFocus: false,
  retry: 1,
};

export const useCiCatalogQuery = (enabled = true) =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'catalog'],
    queryFn: ({ signal }) => fetchCiCatalog(signal),
    enabled,
  });

export const useCiDatasetQuery = (repo: CiRepoKey | null, enabled = true) =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'repo', repo],
    queryFn: ({ signal }) => fetchCiDataset(repo!, signal),
    enabled: enabled && repo !== null,
  });

export const useCiDatasetsQuery = (
  enabled = true,
  { reuseFreshData = false }: { reuseFreshData?: boolean } = {}
) =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'overview', 'page-week'],
    queryFn: ({ signal }) => fetchCiDatasets(signal),
    staleTime: reuseFreshData ? 15_000 : 0,
    refetchOnMount: reuseFreshData ? true : 'always',
    enabled,
  });

export const useCiPainOverviewQuery = (enabled = true) =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'pain-overview'],
    queryFn: ({ signal }) => fetchCiPainOverview(signal),
    staleTime: 0,
    refetchOnMount: 'always',
    enabled,
  });

export const useCiPainTrendsQuery = (commonOnly = false, enabled = true) =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'pain-trends', commonOnly],
    queryFn: ({ signal }) => fetchCiPainTrends(signal, commonOnly),
    staleTime: 0,
    refetchOnMount: 'always',
    enabled,
  });

export const useCiCommonIssuesQuery = (enabled: boolean, period?: 'week') =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'common-issues', period],
    queryFn: ({ signal }) => fetchCiCommonIssues(signal, period),
    enabled,
  });

export const useCiRepoComparisonQuery = (filters: CiRepoComparisonFilters) =>
  useQuery({
    ...queryOptions,
    queryKey: ['ci-data', 'overview', 'repo-comparison', filters],
    queryFn: ({ signal }) => fetchCiRepoComparison(filters, signal),
    keepPreviousData: true,
    staleTime: 0,
  });

export const useCiReportPageQuery = (
  repo: string | undefined,
  period: string | undefined,
  enabled = true
) => {
  const client = useQueryClient();
  const key = ['ci-data', 'report-page', repo, period];
  const query = useQuery({
    ...queryOptions,
    queryKey: key,
    queryFn: ({ signal }) => fetchCiReportPage(repo, period, signal),
    enabled,
  });
  return {
    ...query,
    refreshAfterTracking: () => {
      void client.invalidateQueries({
        queryKey: ['ci-data', 'report-page', repo],
      });
      void client.invalidateQueries({ queryKey: ['ci-data', 'overview'] });
      void client.invalidateQueries({ queryKey: ['ci-data', 'common-issues'] });
    },
  };
};
