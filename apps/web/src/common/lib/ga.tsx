import * as React from 'react';
import Script from 'next/script';
import { useRouter } from 'next/router';
import { isDev } from '@common/constant';
import { isCommunityExperiencePath } from '@common/utils/communityExperienceRoutes';

// https://developers.google.com/analytics/devguides/collection/gtagjs/pages
export const pageview = (url: string, id?: string) => {
  if (!window.gtag || isCommunityExperiencePath(url)) {
    return;
  }

  if (!(id || window._gaTrackingId)) {
    console.warn('gaTrackingId is not defined');
    return;
  }

  window.gtag('config', id || window._gaTrackingId, {
    page_path: url,
  });
};

// https://developers.google.com/analytics/devguides/collection/gtagjs/events
export const event = ({
  action,
  category,
  label,
  value,
}: {
  action: string;
  category: string;
  label: string;
  value: string;
}) => {
  if (!window.gtag) {
    console.warn('window.gtag is not defined');
    return;
  }

  window.gtag('event', action, {
    event_category: category,
    event_label: label,
    value: value,
  });
};

// Put this in _document.tsx
export const GAScripts = ({ id }: { id: string }) => {
  React.useEffect(() => {
    window._gaTrackingId = id;
  }, [id]);

  if (isDev) return null;

  return (
    <>
      <Script
        strategy="afterInteractive"
        async
        src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
      />
      <Script
        id="gtag-init"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${id}', {
              page_path: window.location.pathname,
            });
          `,
        }}
      />
    </>
  );
};

// Use this hook in _app.tsx
export const useAppGA = (gaTrackingId: string) => {
  const router = useRouter();

  React.useEffect(() => {
    let restoreTracking: (() => void) | undefined;
    const updateConsent = (url: string) => {
      if (!isCommunityExperiencePath(url)) {
        restoreTracking?.();
        restoreTracking = undefined;
        return;
      }
      const id = gaTrackingId || window._gaTrackingId;
      if (!id || restoreTracking) return;
      const key = `ga-disable-${id}`;
      const previous = Object.getOwnPropertyDescriptor(window, key);
      restoreTracking = () => {
        if (previous) Object.defineProperty(window, key, previous);
        else Reflect.deleteProperty(window, key);
      };
      Object.assign(window, { [key]: true });
    };
    const handleRouteChange = (url: string) => {
      updateConsent(url);
      pageview(url, gaTrackingId);
    };
    const pauseBeforeExperience = (url: string) => {
      if (isCommunityExperiencePath(url)) updateConsent(url);
    };
    const restoreConsent = () => updateConsent(window.location.pathname);
    restoreConsent();
    router.events.on('routeChangeStart', pauseBeforeExperience);
    router.events.on('routeChangeError', restoreConsent);
    router.events.on('routeChangeComplete', handleRouteChange);
    return () => {
      router.events.off('routeChangeStart', pauseBeforeExperience);
      router.events.off('routeChangeError', restoreConsent);
      router.events.off('routeChangeComplete', handleRouteChange);
      restoreTracking?.();
    };
  }, [gaTrackingId, router.events]);
};
