import type { MetadataRoute } from 'next';

/** Web app manifest (P02-03). Installable on Android and desktop; Add to Home Screen on iOS. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'eFootball Platform',
    short_name: 'eFootball',
    description: 'Competitive eFootball Mobile: players, clans and competitions.',
    lang: 'en',
    dir: 'ltr',
    start_url: '/dashboard?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0b0d10',
    theme_color: '#0b0d10',
    categories: ['sports', 'games', 'social'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
