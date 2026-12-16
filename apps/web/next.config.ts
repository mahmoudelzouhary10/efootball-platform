import type { NextConfig } from 'next';
/**
 * Where the Next.js server reaches the API. Read at BUILD time for rewrites (Next bakes them into
 * the build) and at runtime for server-side session lookups. In production the reverse proxy
 * routes /api straight to the API, so the rewrite is only a development convenience.
 */
const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@efp/contracts'],
  // Same-origin API in development so cookies stay first-party and no CORS is needed.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_INTERNAL_URL}/api/:path*` }];
  },
  // English-only (O-101): the old Arabic-first and /en URLs move permanently to the same page.
  // The query string (e.g. ?token= on email links) is kept.
  async redirects() {
    return ['ar', 'en'].flatMap((prefix) => [
      { source: `/${prefix}`, destination: '/', permanent: true },
      { source: `/${prefix}/:path*`, destination: '/:path*', permanent: true },
    ]);
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // The browser must always check for a new service worker (P02-03).
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, max-age=0' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

export default config;
