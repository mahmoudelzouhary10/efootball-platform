import 'server-only';
import type {
  CompetitionDrawResponse,
  CompetitionResponse,
  CompetitionStandingsResponse,
  EntryListResponse,
  ParticipationResponse,
} from '@efp/contracts';
import { cache } from 'react';
import { getCurrentUser, serverGet } from '@/lib/session';

/** One API call per resource per request, shared by the layout, the pages and metadata. */
const enc = encodeURIComponent;

export const getCompetition = cache((slug: string) =>
  serverGet<CompetitionResponse>(`/competitions/${enc(slug)}`),
);
export const getDraw = cache(async (slug: string) => {
  const r = await serverGet<CompetitionDrawResponse>(`/competitions/${enc(slug)}/draw`);
  return r.ok ? r.data : null;
});
export const getStandings = cache(async (slug: string) => {
  const r = await serverGet<CompetitionStandingsResponse>(`/competitions/${enc(slug)}/standings`);
  return r.ok ? r.data : null;
});
export const getEntries = cache(async (slug: string) => {
  const r = await serverGet<EntryListResponse>(`/competitions/${enc(slug)}/entries`);
  return r.ok ? r.data : null;
});
/** Null when signed out: the page shows the sign-in step itself. */
export const getParticipation = cache(async (slug: string) => {
  if (!(await getCurrentUser())) return null;
  const r = await serverGet<ParticipationResponse>(`/competitions/${enc(slug)}/participation`);
  return r.ok ? r.data : null;
});
