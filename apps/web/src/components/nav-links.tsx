'use client';

import { Gauge, Home, LayoutDashboard, LogIn, Shield, Trophy, type LucideIcon } from 'lucide-react';
import { useTranslations } from '@/lib/copy';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from './ui';

export interface NavItem {
  href: '/' | '/competitions' | '/clans' | '/dashboard' | '/admin' | '/login';
  key: 'home' | 'competitions' | 'clans' | 'dashboard' | 'admin' | 'login';
}

const ICONS: Record<NavItem['key'], LucideIcon> = {
  home: Home,
  competitions: Trophy,
  clans: Shield,
  dashboard: LayoutDashboard,
  admin: Gauge,
  login: LogIn,
};

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** Desktop: inline links in the header. */
export function HeaderNav({ items }: { items: NavItem[] }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  return (
    <ul className="hidden items-center gap-1 md:flex">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'relative rounded-lg px-3 py-2 text-sm font-medium transition',
                active
                  ? 'bg-surface-2 text-ink'
                  : 'text-ink-muted hover:bg-surface-2 hover:text-ink',
              )}
            >
              {t(item.key)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Mobile: a thumb-reachable bottom tab bar, designed for one-handed use. */
export function BottomNav({ items }: { items: NavItem[] }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  return (
    <nav
      aria-label={t('mobileNav')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex max-w-md">
        {items.map((item) => {
          const Icon = ICONS[item.key];
          const active = isActive(pathname, item.href);
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-semibold transition',
                  active ? 'text-ink [&_svg]:text-accent' : 'text-ink-muted',
                )}
              >
                <Icon className="size-5" aria-hidden strokeWidth={active ? 2.25 : 1.75} />
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
