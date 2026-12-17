'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { createFormatter, isValidTimeZone, TZ_COOKIE, type Formatter } from '@/lib/time';

const ZoneContext = createContext('UTC');

/**
 * Renders client components in the same zone the server used (no hydration mismatch). On the
 * first visit the server doesn't know the zone yet: the browser stores it in a functional
 * cookie and the page refreshes once, so every time after that is in the viewer's zone.
 */
export function TimeZoneProvider({ zone, children }: { zone: string; children: ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!isValidTimeZone(browser) || browser === zone) return;
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(browser)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    router.refresh();
  }, [zone, router]);
  return <ZoneContext.Provider value={zone}>{children}</ZoneContext.Provider>;
}

/** Client components: dates and times in the viewer's time zone. */
export function useFormatter(): Formatter {
  const zone = useContext(ZoneContext);
  return useMemo(() => createFormatter(zone), [zone]);
}
