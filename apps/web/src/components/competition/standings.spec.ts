import type { StandingGroupItem, StandingRowItem } from '@efp/contracts';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { standingPlaces } from '@/lib/competition';
import { StandingsTable } from './standings';

// Entry IDs sort A < B < C < D, and the API lists rows by table position then entry ID. D wins
// the title playoff, so the API's order puts the champion last.
function row(entryId: string, position: number, finalRank: number | null): StandingRowItem {
  return {
    entryId,
    name: `Entry ${entryId.slice(-1)}`,
    position,
    tied: true,
    finalRank,
    played: 3,
    won: 2,
    drawn: 0,
    lost: 1,
    scoreFor: 5,
    scoreAgainst: 3,
    difference: 2,
    points: 6,
  };
}

const [A, B, C, D] = [
  '00000000-0000-4000-8000-00000000000a',
  '00000000-0000-4000-8000-00000000000b',
  '00000000-0000-4000-8000-00000000000c',
  '00000000-0000-4000-8000-00000000000d',
];

const locked: StandingGroupItem = {
  groupNo: 1,
  status: 'locked',
  provisional: false,
  rows: [row(A, 1, 2), row(B, 1, 2), row(C, 1, 2), row(D, 1, 1)],
  playoffs: [],
};

describe('standings display order', () => {
  it('shows a locked table by final rank: the playoff winner with the highest ID comes first', () => {
    const places = standingPlaces(locked);
    expect(places.map((p) => p.place)).toEqual([1, 2, 2, 2]);
    expect(places[0]?.row.entryId).toBe(D);
    expect(places.map((p) => p.shared)).toEqual([false, true, true, true]);
  });

  it('renders the places 1, 2=, 2=, 2= in that order', () => {
    const html = renderToStaticMarkup(
      createElement(StandingsTable, {
        title: 'Group A',
        group: locked,
        entrants: new Map(),
        qualifiers: 1,
        clan: false,
        mine: null,
      }),
    );
    const body = html.slice(html.indexOf('<tbody'));
    const cells = [...body.matchAll(/<tr[^>]*><td[^>]*>(\d+)(<span[^>]*>=<\/span>)?<\/td>/g)];
    expect(cells.map((m) => `${m[1]}${m[2] ? '=' : ''}`)).toEqual(['1', '2=', '2=', '2=']);
    expect(body.indexOf('Entry d')).toBeLessThan(body.indexOf('Entry a'));
  });

  it('keeps the live order before the group is locked', () => {
    const open: StandingGroupItem = {
      ...locked,
      status: 'open',
      rows: [row(A, 1, null), row(B, 2, null), row(D, 3, null)].map((r) => ({
        ...r,
        tied: false,
      })),
    };
    expect(standingPlaces(open).map((p) => [p.place, p.shared])).toEqual([
      [1, false],
      [2, false],
      [3, false],
    ]);
  });
});
