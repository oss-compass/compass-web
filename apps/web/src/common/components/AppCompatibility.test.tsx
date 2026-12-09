import { render, screen } from '@testing-library/react';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import type { AppProps } from 'next/app';
import { browserLanguageDetectorAndReload } from '@common/utils/getLocale';
import CompassApp from '../../pages/_app';

jest.mock('../../styles/globals.scss', () => ({}));
jest.mock('next/head', () => () => null);
jest.mock('next/dynamic', () => () => () => null);
jest.mock('@common/utils/getLocale', () => ({
  browserLanguageDetectorAndReload: jest.fn(),
}));
jest.mock('@common/lib/ga', () => ({
  useAppGA: jest.fn(),
  GAScripts: () => <i data-testid="analytics" />,
}));
jest.mock(
  '@modules/auth/UserInfoFetcher',
  () =>
    function Account() {
      return <i data-testid="account" />;
    }
);
jest.mock(
  '@common/components/AppTranslation',
  () =>
    function Translation({ children }) {
      return <div data-testid="translations">{children}</div>;
    }
);
jest.mock(
  '@common/components/CommunityExperienceButtonStyles',
  () => () => null
);
jest.mock(
  '@common/components/SiteTracking',
  () =>
    function Tracking() {
      return <i data-testid="site-tracking" />;
    }
);

const community = '/intelligent-analysis/experience/issue-contribution';
const queryKey = ['ordinary-page'];
let observedClient: QueryClient;

function Page() {
  observedClient = useQueryClient();
  return null;
}

const app = (pathname: string) => (
  <CompassApp
    Component={Page}
    pageProps={{}}
    gaTrackingId="G-TEST"
    router={{ pathname, asPath: pathname, isReady: true } as AppProps['router']}
  />
);

beforeEach(() => jest.clearAllMocks());

it('retains the ordinary page cache and restores site services across community navigation', () => {
  const view = render(app('/settings/profile'));
  const firstClient = observedClient;
  firstClient.setQueryData(queryKey, 'cached data');
  expect(screen.getByTestId('translations')).toBeTruthy();
  expect(screen.getByTestId('account')).toBeTruthy();
  expect(screen.getByTestId('analytics')).toBeTruthy();

  view.rerender(app(community));
  expect(observedClient).toBe(firstClient);
  expect(screen.queryByTestId('translations')).toBeNull();
  expect(screen.queryByTestId('account')).toBeNull();
  expect(screen.queryByTestId('site-tracking')).toBeNull();

  view.rerender(app('/settings/profile'));
  expect(observedClient.getQueryData(queryKey)).toBe('cached data');
  expect(observedClient).toBe(firstClient);
  expect(screen.getByTestId('translations')).toBeTruthy();
  expect(screen.getByTestId('account')).toBeTruthy();
  expect(screen.getByTestId('site-tracking')).toBeTruthy();
  expect(browserLanguageDetectorAndReload).toHaveBeenCalledTimes(1);
});

it('defers language detection until the first ordinary page after a community entry', () => {
  const view = render(app(community));
  expect(browserLanguageDetectorAndReload).not.toHaveBeenCalled();
  view.rerender(app('/about'));
  expect(browserLanguageDetectorAndReload).toHaveBeenCalledTimes(1);
});
