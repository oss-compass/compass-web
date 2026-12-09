import {
  issueReportInitialScript,
  issueReportRequestUrl,
  requestIssueReport,
} from './reportRequest';

const originalFetch = global.fetch;
const filters = {
  org: 'cann',
  platform: 'gitcode',
  community: 'cann/hixl',
  period: '2026-11-30_to_2026-12-06',
  version: 'v4',
};

afterEach(() => {
  global.fetch = originalFetch;
  delete window.issueReportInitialRequest;
  window.history.replaceState({}, '', '/');
});

it('starts the exact report read from the document and reuses it at hydration', async () => {
  const response = { ok: true };
  const fetchMock = jest.fn().mockResolvedValue(response);
  global.fetch = fetchMock;
  window.history.replaceState(
    {},
    '',
    '/?repo=cann%2Fhixl&period=2026-11-30_to_2026-12-06&platform=gitcode&version=v4'
  );

  window.eval(issueReportInitialScript(filters.org));

  expect(fetchMock).toHaveBeenCalledWith(issueReportRequestUrl(filters));
  await expect(requestIssueReport(filters)).resolves.toBe(response);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('uses a normal request when the browser document opened another report', async () => {
  const fetchMock = jest.fn().mockResolvedValue({ ok: true });
  global.fetch = fetchMock;
  const url = issueReportRequestUrl(filters);
  window.issueReportInitialRequest = { url, response: Promise.resolve(null) };
  const other = { ...filters, community: 'cann/pypto' };
  const { signal } = new AbortController();

  await requestIssueReport(other, signal);

  expect(fetchMock).toHaveBeenCalledWith(issueReportRequestUrl(other), {
    signal,
  });
  expect(window.issueReportInitialRequest).toBeUndefined();
});
