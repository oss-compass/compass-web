import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import toast from 'react-hot-toast';
import { fetchIssuePainTrackings, fetchIssueReportData } from './data';
import type {
  IssuePainTrackingResponse,
  IssueReportCatalogRecord,
  IssueReportRecord,
} from './types';

const getSingleQueryValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export function useIssueReportData(org?: string) {
  const router = useRouter();
  const requestedPlatform = getSingleQueryValue(router.query.platform);
  const requestedCommunity = getSingleQueryValue(router.query.repo);
  const requestedPeriod = getSingleQueryValue(router.query.period);
  const requestedVersion = getSingleQueryValue(router.query.version);
  const [catalog, setCatalog] = useState<IssueReportCatalogRecord[]>([]);
  const [report, setReport] = useState<IssueReportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [initialStageId, setInitialStageId] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const loadedReportKey = useRef<string | null>(null);
  const initialTracking = useRef<{
    reportKey: string;
    response: Promise<IssuePainTrackingResponse | null>;
  } | null>(null);
  const refresh = useCallback(
    () => setRefreshVersion((value) => value + 1),
    []
  );

  useEffect(() => {
    if (!router.isReady) return;

    const controller = new AbortController();
    const requestKey = JSON.stringify([
      org,
      requestedPlatform,
      requestedCommunity,
      requestedPeriod,
      requestedVersion,
    ]);
    const backgroundRefresh = loadedReportKey.current === requestKey;
    if (!backgroundRefresh) {
      loadedReportKey.current = null;
      setLoading(true);
      setReport(null);
    }
    setLoadError(false);

    void fetchIssueReportData(
      {
        org,
        platform: requestedPlatform,
        community: requestedCommunity,
        period: requestedPeriod,
        version: requestedVersion,
      },
      controller.signal
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        loadedReportKey.current = requestKey;
        if (!backgroundRefresh) {
          setInitialStageId(
            response.report?.data.report_context.stages.find(
              (stage) => !stage.is_lens
            )?.id ?? ''
          );
        }
        setCatalog(response.catalog);
        setReport(response.report);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === 'AbortError')
          return;
        if (backgroundRefresh) {
          toast.error('操作已保存，但报告数据刷新失败，请稍后重试');
          return;
        }
        setCatalog([]);
        setReport(null);
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    // 完整链接已包含报告文档的四个组成字段，可以同时请求跟踪数据。
    // 组织页仍以服务端返回的报告为准，避免绕过组织筛选。
    if (
      !org &&
      !backgroundRefresh &&
      requestedPlatform &&
      requestedCommunity &&
      requestedPeriod &&
      requestedVersion
    ) {
      const reportKey = [
        requestedPlatform,
        requestedCommunity,
        requestedPeriod,
        requestedVersion,
      ].join(':');
      initialTracking.current = {
        reportKey,
        response: fetchIssuePainTrackings(
          requestedCommunity,
          requestedPeriod,
          controller.signal,
          reportKey
        ).catch(() => null),
      };
    }

    return () => {
      initialTracking.current = null;
      controller.abort();
    };
  }, [
    org,
    requestedCommunity,
    requestedPeriod,
    requestedPlatform,
    requestedVersion,
    router.isReady,
    refreshVersion,
  ]);

  const takeInitialTracking = useCallback((reportKey: string) => {
    const request = initialTracking.current;
    if (request?.reportKey !== reportKey) return undefined;
    initialTracking.current = null;
    return request.response;
  }, []);

  return {
    catalog,
    report,
    loading,
    loadError,
    initialStageId,
    refreshVersion,
    refresh,
    requestedPlatform,
    requestedCommunity,
    requestedPeriod,
    requestedVersion,
    takeInitialTracking,
  };
}
