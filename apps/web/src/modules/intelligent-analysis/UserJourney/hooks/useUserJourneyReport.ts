import { useQuery } from '@tanstack/react-query';
import { UserJourneyProjectData, BackendReportData } from '../types';
import {
  USER_JOURNEY_PROJECT_REPORT_MAP,
  UserJourneyProjectFileKey,
} from '../rawData/registry';
import { buildUserJourneyProjectData } from '../rawData/transform';
import { attachProjectRegistryMeta } from '../rawData/loader';
import { compassApiFetch } from '../rawData/apiClient';

const fetchUserJourneyReport = async (
  projectFileKey: UserJourneyProjectFileKey
): Promise<UserJourneyProjectData> => {
  // 优先调用后端 API
  try {
    const report = await compassApiFetch<BackendReportData>(
      `/reports/${projectFileKey}`
    );
    const projectData = buildUserJourneyProjectData(report);
    return attachProjectRegistryMeta(projectData, projectFileKey);
  } catch {
    // 后端不可用时回退到静态文件
    const staticUrl = USER_JOURNEY_PROJECT_REPORT_MAP[projectFileKey];
    if (!staticUrl) {
      throw new Error(`No report found for key: ${projectFileKey}`);
    }
    const res = await fetch(staticUrl);
    if (!res.ok) {
      throw new Error(
        `Failed to fetch UserJourney report: ${projectFileKey} (${res.status})`
      );
    }
    const report = (await res.json()) as BackendReportData;
    const projectData = buildUserJourneyProjectData(report);
    return attachProjectRegistryMeta(projectData, projectFileKey);
  }
};

/**
 * 加载单个项目的报告数据。
 * 基于 react-query，相同 projectFileKey 只 fetch 一次，自动缓存与去重。
 */
export const useUserJourneyReport = (
  projectFileKey: UserJourneyProjectFileKey | undefined,
  options?: { enabled?: boolean }
) => {
  return useQuery({
    queryKey: ['userJourneyReport', projectFileKey],
    queryFn: async (): Promise<UserJourneyProjectData> => {
      return await fetchUserJourneyReport(projectFileKey!);
    },
    enabled: (options?.enabled ?? true) && !!projectFileKey,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
};

// The parent loads the protected snapshot. No credentials enter the iframe.
export function receivePreviewReport(
  signal?: AbortSignal
): Promise<BackendReportData> {
  return new Promise((resolve, reject) => {
    if (window.parent === window || signal?.aborted) {
      reject(new Error('请从报告审核页打开预览'));
      return;
    }
    const origin = document.referrer
      ? new URL(document.referrer).origin
      : window.location.origin;
    const clear = () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', receive);
      signal?.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      clear();
      reject(new Error('报告预览已取消或超时'));
    };
    const receive = (event: MessageEvent) => {
      if (
        event.source !== window.parent ||
        event.origin !== origin ||
        event.data?.type !== 'journey-review-snapshot' ||
        !event.data.report
      )
        return;
      clear();
      resolve(event.data.report);
    };
    const timer = window.setTimeout(cancel, 30000);
    window.addEventListener('message', receive);
    signal?.addEventListener('abort', cancel);
    window.parent.postMessage('journey-review-ready', origin);
  });
}

export const usePreviewUserJourneyReport = (
  reviewId: string | undefined,
  options?: { enabled?: boolean }
) => {
  return useQuery({
    queryKey: ['previewUserJourneyReport', reviewId],
    queryFn: async ({ signal }) =>
      buildUserJourneyProjectData(await receivePreviewReport(signal)),
    enabled: (options?.enabled ?? true) && !!reviewId,
    cacheTime: 0,
    retry: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
};
