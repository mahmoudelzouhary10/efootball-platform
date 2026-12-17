import 'server-only';
import { cookies } from 'next/headers';
import { createFormatter, safeTimeZone, TZ_COOKIE, type Formatter } from './time';

/** The viewer's IANA time zone, from the functional cookie the browser sets. UTC until known. */
export async function getViewerTimeZone(): Promise<string> {
  try {
    return safeTimeZone((await cookies()).get(TZ_COOKIE)?.value);
  } catch {
    return 'UTC'; // outside a request (build, tests)
  }
}

/** Server components: dates and times in the viewer's time zone. */
export async function getFormatter(): Promise<Formatter> {
  return createFormatter(await getViewerTimeZone());
}
