import { useQuery } from '@tanstack/react-query';
import { metricWeek, type WeeklySnapshot } from '../weeklyMetrics';

export const useWeeklyMetrics = () =>
  useQuery({
    queryKey: ['ci-data', 'weekly-metrics', metricWeek.week_start],
    queryFn: async ({ signal }): Promise<WeeklySnapshot> => {
      const response = await fetch('/api/intelligent-analysis/ci-metrics', {
        signal,
      });
      if (!response.ok) throw new Error('周指标请求失败');
      return response.json();
    },
    staleTime: 300000,
    retry: 1,
  });
