import type { MeResponse } from '@efp/contracts';
import { getTranslations } from '@/lib/copy';
import Link from 'next/link';
import { isStaff } from '@/lib/session';
import { BottomNav, HeaderNav, type NavItem } from './nav-links';
import { buttonClass } from './ui';

function navItems(user: MeResponse | null): NavItem[] {
  const items: NavItem[] = [
    { href: '/', key: 'home' },
    { href: '/competitions', key: 'competitions' },
    { href: '/clans', key: 'clans' },
  ];
  if (user) items.push({ href: '/dashboard', key: 'dashboard' });
  else items.push({ href: '/login', key: 'login' });
  if (isStaff(user)) items.push({ href: '/admin', key: 'admin' });
  return items;
}

/** Platform mark (placeholder until a brand is chosen, O-52). Chalk on graphite. */
export function Mark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 36" className={className} aria-hidden>
      <path d="M16 1 31 5.5v16.6L16 35 1 22.1V5.5z" fill="var(--color-chalk)" />
      <path d="M16 6.5 26 9.6v11L16 29.4 6 20.6v-11z" fill="var(--color-bg)" />
      <path d="M16 11.5 21 13v6l-5 4.4-5-4.4v-6z" fill="var(--color-chalk)" />
    </svg>
  );
}

export async function SiteHeader({ user }: { user: MeResponse | null }) {
  const t = await getTranslations();
  const items = navItems(user);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-8">
            <Link href="/" aria-label={t('meta.appName')} className="flex items-center gap-2.5">
              <Mark />
              <span className="hidden whitespace-nowrap font-display text-lg font-extrabold [font-stretch:88%] sm:inline">
                {t('meta.appName')}
              </span>
            </Link>
            <HeaderNav items={items} />
          </div>

          <div className="flex items-center gap-1 whitespace-nowrap text-sm">
            {user ? (
              <Link
                href="/account"
                aria-label={t('nav.account')}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                <span className="grid size-7 place-items-center rounded-full bg-surface-3 font-display text-xs font-semibold text-ink">
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline" dir="ltr">
                  {user.username}
                </span>
              </Link>
            ) : (
              <Link href="/register" className={buttonClass('primary', 'sm')}>
                {t('nav.register')}
              </Link>
            )}
          </div>
        </div>
      </header>
      <BottomNav items={items} />
    </>
  );
}
