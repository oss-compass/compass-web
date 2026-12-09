import type { PropsWithChildren } from 'react';
import type { AppProps } from 'next/app';
import { appWithTranslation } from 'next-i18next';
import i18nextConfig from '../../../next-i18next.config.js';

const AppTranslation = ({ children }: PropsWithChildren<AppProps>) => (
  <>{children}</>
);

export default appWithTranslation(AppTranslation, i18nextConfig);
