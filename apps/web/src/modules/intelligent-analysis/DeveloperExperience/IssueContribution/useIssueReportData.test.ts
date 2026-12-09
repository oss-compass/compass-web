import { renderHook } from '@testing-library/react';
import { fetchIssuePainTrackings, fetchIssueReportData } from './data';
import { useIssueReportData } from './useIssueReportData';

let mockQuery: Record<string, string>;
jest.mock('next/router', () => ({
  useRouter: () => ({ isReady: true, query: mockQuery }),
}));
jest.mock('./data', () => ({
  fetchIssueReportData: jest.fn(),
  fetchIssuePainTrackings: jest.fn(),
}));

const fetchReport = jest.mocked(fetchIssueReportData);
const fetchTracking = jest.mocked(fetchIssuePainTrackings);
const query = {
  platform: 'gitcode',
  repo: 'cann/hixl',
  period: '2026-11-30_to_2026-12-06',
  version: 'v4',
};
const key = 'gitcode:cann/hixl:2026-11-30_to_2026-12-06:v4';

beforeEach(() => {
  jest.resetAllMocks();
  mockQuery = query;
  fetchReport.mockImplementation(() => new Promise(() => {}));
  fetchTracking.mockImplementation(() => new Promise(() => {}));
});

it('starts both reads while the report is pending and reuses matching tracking once', () => {
  const { result, unmount } = renderHook(() => useIssueReportData());
  expect(fetchReport).toHaveBeenCalledTimes(1);
  expect(fetchTracking).toHaveBeenCalledWith(
    query.repo,
    query.period,
    expect.any(AbortSignal),
    key
  );
  expect(result.current.report).toBeNull();
  expect(result.current.takeInitialTracking('another-report')).toBeUndefined();
  expect(result.current.takeInitialTracking(key)).toBeInstanceOf(Promise);
  expect(result.current.takeInitialTracking(key)).toBeUndefined();
  unmount();
  expect(fetchTracking.mock.calls[0][2]?.aborted).toBe(true);
});

it('waits for report selection on an organization route or incomplete link', () => {
  const { unmount } = renderHook(() => useIssueReportData('cann'));
  expect(fetchReport).toHaveBeenCalledWith(
    expect.objectContaining({ org: 'cann' }),
    expect.any(AbortSignal)
  );
  expect(fetchTracking).not.toHaveBeenCalled();
  unmount();

  mockQuery = { repo: query.repo };
  renderHook(() => useIssueReportData());
  expect(fetchTracking).not.toHaveBeenCalled();
});
