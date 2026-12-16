import { createNavigation } from 'next-intl/navigation';
import { defineRouting } from 'next-intl/routing';

/**
 * English-only interface (O-101), stage 1 of the migration: one locale and no locale in URLs.
 * next-intl stays until stage 2 (O-102) removes it with the design rollout. Old /ar and /en
 * URLs redirect permanently (next.config.ts).
 */
export const routing = defineRouting({
  locales: ['en'],
  defaultLocale: 'en',
  localePrefix: 'never',
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];

export const { Link, redirect, usePathname, useRouter } = createNavigation(routing);
