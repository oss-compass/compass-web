import { useEffect } from 'react';
import {
  TrackingManager,
  useRouteTracking,
  useUserTracking,
} from '@common/monumentedStation';

export default function SiteTracking() {
  useUserTracking();
  useRouteTracking();
  useEffect(() => {
    const manager = TrackingManager.getInstance();
    manager.init();
    return () => manager.destroy();
  }, []);
  return null;
}
