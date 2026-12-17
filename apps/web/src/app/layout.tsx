import './fonts.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { getTranslations } from '@/lib/copy';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { ServiceWorker } from '@/components/pwa';
import { SiteHeader } from '@/components/site-header';
import { TimeZoneProvider } from '@/components/time-zone';
import { getViewerTimeZone } from '@/lib/time-server';
import { getCurrentUser } from '@/lib/session';

export const viewport: Viewport = { themeColor: '#0b0d10', width: 'device-width', initialScale: 1 };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    title: { default: t('appName'), template: `%s · ${t('appName')}` },
    description: t('description'),
    applicationName: t('appName'),
    appleWebApp: { capable: true, title: 'eFootball', statusBarStyle: 'default' },
    icons: { apple: '/icons/apple-touch-icon.png' },
    formatDetection: { telephone: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Preload the Latin faces of the interface. The Arabic subset of IBM Plex Sans Arabic stays
  // available (unicode-range) for user content in Arabic: names, clan names, bios.
  for (const file of ['archivo-latin-wdth-normal', 'ibm-plex-sans-latin-400-normal']) {
    preload(`/fonts/${file}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }

  const user = await getCurrentUser();
  const t = await getTranslations('nav');
  const zone = await getViewerTimeZone();

  return (
    <html lang="en" dir="ltr">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-chalk focus:px-4 focus:py-2 focus:text-chalk-ink"
        >
          {t('skipToContent')}
        </a>
        <TimeZoneProvider zone={zone}>
          <SiteHeader user={user} />
          <main id="main">{children}</main>
          <ServiceWorker />
        </TimeZoneProvider>
      </body>
    </html>
  );
}
