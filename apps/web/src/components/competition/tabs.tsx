'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from '@/lib/copy';
import { cx } from '../ui';

const TABS = ['', 'bracket', 'fixtures', 'entrants', 'rules'] as const;
const KEYS: Record<(typeof TABS)[number], string> = {
  '': 'overview',
  bracket: 'bracket',
  fixtures: 'fixtures',
  entrants: 'entrants',
  rules: 'rules',
};

/** The competition's sections. Scrolls sideways on a phone; never wraps into two rows. */
export function CompetitionTabs({ slug, hasDraw }: { slug: string; hasDraw: boolean }) {
  const t = useTranslations('competitions.tabs');
  const pathname = usePathname();
  const base = `/competitions/${slug}`;
  return (
    <nav aria-label={t('label')} className="-mx-4 mt-5 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {TABS.filter((tab) => hasDraw || (tab !== 'bracket' && tab !== 'fixtures')).map((tab) => {
          const href = tab ? `${base}/${tab}` : base;
          const active = pathname === href;
          return (
            <li key={tab || 'overview'}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition',
                  active
                    ? 'border-chalk text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink',
                )}
              >
                {t(KEYS[tab])}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
