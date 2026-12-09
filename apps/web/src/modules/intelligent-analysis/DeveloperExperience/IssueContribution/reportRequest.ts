import type { IssueReportFilters } from './types';

const apiBase =
  process.env.NEXT_PUBLIC_COMPASS_API_URL?.replace(/\/$/, '') || '';
const prefix =
  process.env.NEXT_PUBLIC_USER_JOURNEY_API_PREFIX ||
  '/user-journey-api/user-journey';
export const issueReportsEndpoint = `${apiBase}${prefix}/issue-experience/reports`;

const queryParameters = [
  ['platform', 'platform'],
  ['community', 'repo'],
  ['period', 'period'],
  ['version', 'version'],
] as const;

export function issueReportRequestUrl(filters: IssueReportFilters): string {
  const query = new URLSearchParams();
  if (filters.org) query.set('org', filters.org);
  for (const [name] of queryParameters) {
    const value = filters[name];
    if (value) query.set(name, value);
  }
  const search = query.toString();
  return search ? `${issueReportsEndpoint}?${search}` : issueReportsEndpoint;
}

declare global {
  interface Window {
    issueReportInitialRequest?: {
      url: string;
      response: Promise<Response | null>;
    };
  }
}

export const issueReportInitialScript = (org?: string) => {
  const config = JSON.stringify({
    endpoint: issueReportsEndpoint,
    org,
    queryParameters,
  }).replace(/</g, '\\u003c');

  // The static report shell does not have the browser's search parameters.
  return `(function(config) {
    var search = new URLSearchParams(window.location.search);
    var query = new URLSearchParams();
    if (config.org) query.set('org', config.org);
    for (var pair of config.queryParameters) {
      var value = search.get(pair[1]);
      if (value) query.set(pair[0], value);
    }
    var url = config.endpoint + (query.toString() ? '?' + query : '');
    window.issueReportInitialRequest = {
      url: url,
      response: fetch(url).catch(function() { return null; })
    };
  })(${config});`;
};

export async function requestIssueReport(
  filters: IssueReportFilters,
  signal?: AbortSignal
): Promise<Response> {
  const url = issueReportRequestUrl(filters);
  if (typeof window !== 'undefined' && window.issueReportInitialRequest) {
    const request = window.issueReportInitialRequest;
    delete window.issueReportInitialRequest;
    if (request.url === url) {
      const response = await request.response;
      if (response) return response;
    }
  }
  return fetch(url, { signal });
}
