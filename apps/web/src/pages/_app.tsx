import { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import dynamic from 'next/dynamic';
import App, { AppContext, AppProps } from 'next/app';
import { Toaster } from 'react-hot-toast';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AppTranslation from '@common/components/AppTranslation';
import CommunityExperienceButtonStyles from '@common/components/CommunityExperienceButtonStyles';
import SiteTracking from '@common/components/SiteTracking';
import { useAppGA, GAScripts } from '@common/lib/ga';
import { browserLanguageDetectorAndReload } from '@common/utils/getLocale';
import {
  isCommunityExperiencePath,
  isStandaloneExperiencePath,
} from '@common/utils/communityExperienceRoutes';
import UserInfoFetcher from '@modules/auth/UserInfoFetcher';

import '../styles/globals.scss';

const NextNProgress = dynamic(() => import('nextjs-progressbar'), {
  ssr: false,
});

const ReactQueryDevtools =
  process.env.NODE_ENV === 'development'
    ? dynamic(
        () =>
          import('@tanstack/react-query-devtools').then(
            (mod) => mod.ReactQueryDevtools
          ),
        { ssr: false }
      )
    : () => null;

type TProps = AppProps & {
  gaTrackingId: string;
};

function CompassApp(props: TProps) {
  const {
    Component,
    pageProps: { session, ...pageProps },
    gaTrackingId,
    router,
  } = props;
  const communityExperience = isCommunityExperiencePath(router.pathname);
  const standaloneExperience = isStandaloneExperiencePath(router.pathname);

  useAppGA(gaTrackingId);
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            retry: false,
          },
        },
      })
  );

  const checkedSiteLocale = useRef(false);
  useEffect(() => {
    if (communityExperience || checkedSiteLocale.current) return;
    checkedSiteLocale.current = true;
    browserLanguageDetectorAndReload();
  }, [communityExperience]);

  useEffect(() => {
    if (!standaloneExperience) return;
    // Pages Router can overwrite the document language when it resolves the URL.
    const frame = requestAnimationFrame(() => {
      document.documentElement.lang = 'zh';
    });
    return () => cancelAnimationFrame(frame);
  }, [standaloneExperience, router.asPath, router.isReady]);

  return (
    <QueryClientProvider client={queryClient}>
      <Head>
        <title>{pageProps.reportMetadata?.title || 'OSS Compass'}</title>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width" />
        <meta
          name="keywords"
          content={[
            pageProps.reportMetadata?.keywords,
            'Ecosystem Evaluation System,Code Compliance Guarantee,Code Security Guarantee,Robustness,Productivity,Collaboration Development Index,Community,Community Service and Support,',
          ]
            .filter(Boolean)
            .join(',')}
        />
        <meta
          name="description"
          content="We help open source projects gain insight into its trends, and getting more value of it."
        />
        <link rel="shortcut icon" href="/favicon.ico" />
      </Head>
      {communityExperience ? null : (
        <>
          <SiteTracking />
          <GAScripts id={gaTrackingId} />
        </>
      )}
      <NextNProgress
        startPosition={0.15}
        color="#3A5BEF"
        options={{ showSpinner: false }}
      />
      <Toaster
        containerStyle={{ top: 100 }}
        // toastOptions={{
        //   style: {
        //     margin: 0,
        //     padding: 0,
        //     boxShadow: 'none',
        //     background: 'transparent',
        //   },
        // }}
      />
      {standaloneExperience ? null : <UserInfoFetcher />}
      <CommunityExperienceButtonStyles />
      {standaloneExperience ? (
        <Component {...pageProps} />
      ) : (
        <AppTranslation {...props}>
          <Component {...pageProps} />
        </AppTranslation>
      )}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}

CompassApp.getInitialProps = async (context: AppContext) => {
  const initialProps = await App.getInitialProps(context);

  // most projects use NEXT_PUBLIC_ prefix for Google Analytics id env
  // but this project use GOOGLE_ANALYTICS as a runtime env
  const gaId = process.env.GOOGLE_ANALYTICS;

  return { ...initialProps, gaTrackingId: gaId };
};

export default CompassApp;
