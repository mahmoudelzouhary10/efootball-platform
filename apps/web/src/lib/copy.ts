import messages from '@/messages/en.json';

/**
 * The interface copy (English-only, O-101). Every string the interface shows lives in
 * `messages/en.json`, so wording stays consistent and error codes map to one sentence each.
 *
 * This replaces next-intl (O-102, P02-02). There is no locale switching and no translation
 * framework: a lookup, `{name}` interpolation and ICU-style plurals (`{count, plural, =0 {…}
 * one {# …} other {# …}}`), which is all the catalogue uses.
 *
 * User content (names, clan names, chat) is never passed through here; it can be in any
 * language and is isolated with `<bdi>` / `isolate()` where it is shown.
 */

export type CopyValues = Record<string, string | number>;

export interface Translator {
  (key: string, values?: CopyValues): string;
  has(key: string): boolean;
}

const plural = new Intl.PluralRules('en');

function lookup(path: string): unknown {
  let node: unknown = messages;
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object' || !(part in node)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

/** Index of the `}` that closes the `{` at `open`. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  throw new Error(`Unbalanced braces in message: ${text}`);
}

function formatPlural(body: string, count: number, values: CopyValues): string {
  // body: "=0 {No members} one {# member} other {# members}"
  const branches = new Map<string, string>();
  let i = 0;
  while (i < body.length) {
    const open = body.indexOf('{', i);
    if (open === -1) break;
    const selector = body.slice(i, open).trim();
    const end = closing(body, open);
    branches.set(selector, body.slice(open + 1, end));
    i = end + 1;
  }
  const chosen =
    branches.get(`=${count}`) ?? branches.get(plural.select(count)) ?? branches.get('other') ?? '';
  return formatMessage(chosen, values).replaceAll('#', String(count));
}

export function formatMessage(message: string, values: CopyValues = {}): string {
  let out = '';
  let i = 0;
  while (i < message.length) {
    const open = message.indexOf('{', i);
    if (open === -1) {
      out += message.slice(i);
      break;
    }
    out += message.slice(i, open);
    const end = closing(message, open);
    const inner = message.slice(open + 1, end);
    const pluralMatch = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(inner);
    if (pluralMatch) {
      const count = Number(values[pluralMatch[1]!]);
      out += formatPlural(pluralMatch[2]!, count, values);
    } else {
      const name = inner.trim();
      out += name in values ? String(values[name]) : `{${name}}`;
    }
    i = end + 1;
  }
  return out;
}

function missing(path: string): string {
  // A missing key is a bug: loud everywhere except production, where the key path is shown.
  if (process.env.NODE_ENV !== 'production') throw new Error(`Missing copy: ${path}`);
  return path;
}

export function createTranslator(namespace?: string): Translator {
  const full = (key: string) => (namespace ? `${namespace}.${key}` : key);
  const t = ((key: string, values?: CopyValues) => {
    const message = lookup(full(key));
    if (typeof message !== 'string') return missing(full(key));
    return formatMessage(message, values);
  }) as Translator;
  t.has = (key: string) => typeof lookup(full(key)) === 'string';
  return t;
}

/** In client and server components alike (the catalogue is static). */
export const useTranslations = createTranslator;

/** Server components. Async for drop-in use in `Promise.all` with data fetches. */
export async function getTranslations(namespace?: string): Promise<Translator> {
  return createTranslator(namespace);
}

/**
 * Dates and times, en-GB with a 24-hour clock (O-103). Always in UTC and labelled, so the
 * server and the browser render the same text (no hydration mismatch) and nobody misreads a
 * match time. Per-user time zones arrive with match scheduling.
 */
export interface Formatter {
  dateTime(date: Date | number, options?: Intl.DateTimeFormatOptions): string;
}

const formatter: Formatter = {
  dateTime(date, options = { dateStyle: 'medium' }) {
    const text = new Intl.DateTimeFormat('en-GB', {
      ...options,
      hourCycle: options.timeStyle || options.hour ? 'h23' : undefined,
      timeZone: 'UTC',
    }).format(date);
    return options.timeStyle || options.hour ? `${text} UTC` : text;
  },
};

export const useFormatter = (): Formatter => formatter;
export async function getFormatter(): Promise<Formatter> {
  return formatter;
}
