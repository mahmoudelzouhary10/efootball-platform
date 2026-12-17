import './fonts.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { getTranslations } from '@/lib/copy';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { ServiceWorker } from '@/components/pwa';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/session';

export const viewport: Viewport = { themeColor: '#0e1420', width: 'device-width', initialScale: 1 };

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
  // Preload the Latin faces of the interface. The Arabic subsets of the same families stay
  // available (unicode-range) for user content in Arabic: names, clan names, chat.
  for (const file of ['readex-pro-latin-700-normal', 'ibm-plex-sans-arabic-latin-400-normal']) {
    preload(`/fonts/${file}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  }

  const user = await getCurrentUser();
  const t = await getTranslations('nav');

  return (
    <html lang="en" dir="ltr">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
        >
          {t('skipToContent')}
        </a>
        <SiteHeader user={user} />
        <main id="main">{children}</main>
        <ServiceWorker />
      </body>
    </html>
  );
}
