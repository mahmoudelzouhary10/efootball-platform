import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTranslator, formatMessage, getFormatter } from './copy';

describe('formatMessage', () => {
  it('interpolates named values and leaves unknown ones visible', () => {
    expect(formatMessage('Hello {name}', { name: 'Rami' })).toBe('Hello Rami');
    expect(formatMessage('Hello {name}')).toBe('Hello {name}');
  });

  it('keeps Arabic and other user text exactly as given', () => {
    expect(formatMessage('Joined {clan}', { clan: 'فرسان النيل' })).toBe('Joined فرسان النيل');
  });

  it('formats plurals with exact and category branches', () => {
    const m = '{count, plural, =0 {No members} one {# member} other {# members}}';
    expect(formatMessage(m, { count: 0 })).toBe('No members');
    expect(formatMessage(m, { count: 1 })).toBe('1 member');
    expect(formatMessage(m, { count: 7 })).toBe('7 members');
  });

  it('interpolates inside plural branches', () => {
    const m = '{n, plural, one {# code for {who}} other {# codes for {who}}}';
    expect(formatMessage(m, { n: 2, who: 'Salma' })).toBe('2 codes for Salma');
  });
});

describe('createTranslator', () => {
  it('reads namespaced keys and reports has()', () => {
    const t = createTranslator('nav');
    expect(t('skipToContent')).toBeTypeOf('string');
    expect(t.has('skipToContent')).toBe(true);
    expect(t.has('doesNotExist')).toBe(false);
  });

  it('throws on a missing key outside production', () => {
    expect(() => createTranslator('nav')('doesNotExist')).toThrow('Missing copy: nav.doesNotExist');
  });
});

describe('formatter', () => {
  it('uses en-GB, a 24-hour clock, UTC and a label', async () => {
    const f = await getFormatter();
    const d = new Date(Date.UTC(2026, 11, 16, 21, 5));
    expect(f.dateTime(d, { dateStyle: 'medium', timeStyle: 'short' })).toBe(
      '16 Dec 2026, 21:05 UTC',
    );
    expect(f.dateTime(d, { dateStyle: 'medium' })).toBe('16 Dec 2026');
  });
});

/**
 * Every literal key used in the source exists in the catalogue. Only the common pattern
 * `const t = use/getTranslations('ns')` followed by `t('key')` is checked; dynamic keys are
 * guarded by `t.has` at runtime.
 */
describe('catalogue coverage', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name) && !name.endsWith('.spec.ts')) files.push(p);
    }
  };
  walk(join(__dirname, '..'));

  it('finds no missing literal keys', () => {
    const problems: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      // Each call resolves to the nearest preceding assignment of the same name.
      const bindings: { name: string; ns: string; at: number }[] = [];
      for (const m of src.matchAll(
        /const (\w+) = (?:await )?(?:use|get)Translations\('([\w.]+)'\)/g,
      ))
        bindings.push({ name: m[1]!, ns: m[2]!, at: m.index });
      for (const m of src.matchAll(
        /const \[(\w+)[^\]]*\] = await Promise\.all\(\[\s*getTranslations\('([\w.]+)'\)/g,
      ))
        bindings.push({ name: m[1]!, ns: m[2]!, at: m.index });
      for (const name of new Set(bindings.map((b) => b.name))) {
        for (const call of src.matchAll(new RegExp(`\\b${name}\\('([\\w.]+)'`, 'g'))) {
          const binding = bindings
            .filter((b) => b.name === name && b.at < call.index)
            .sort((a, b) => b.at - a.at)[0];
          if (binding && !createTranslator(binding.ns).has(call[1]!))
            problems.push(`${file}: ${binding.ns}.${call[1]}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
