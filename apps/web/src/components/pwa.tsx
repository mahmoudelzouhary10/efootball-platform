'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui';
import { useTranslations } from '@/lib/copy';

/**
 * Registers the service worker (production builds only) and offers a reload when a new version
 * is waiting. The new version never takes over on its own, so a half-filled form is never lost.
 */
let switchRequested = false;

export function ServiceWorker() {
  const t = useTranslations('pwa');
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let reloading = false;
    // Reload only when the user chose to switch: the first install also changes the
    // controller (clients.claim), and that must not reload a page someone is using.
    const onController = () => {
      if (reloading || !switchRequested) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onController);
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const next = reg.installing;
          next?.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) setWaiting(next);
          });
        });
      })
      .catch(() => undefined); // the site works the same without it
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onController);
  }, []);

  if (!waiting) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 p-3 shadow-[var(--shadow-raise)]"
    >
      <p className="text-sm">{t('updateReady')}</p>
      <Button
        size="sm"
        onClick={() => {
          switchRequested = true;
          waiting.postMessage({ type: 'SKIP_WAITING' });
        }}
      >
        {t('reload')}
      </Button>
    </div>
  );
}

// ── install prompt (Android Chrome, desktop Chrome/Edge) ──────────────────────

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  // The browser fires this once, possibly before the install page is open: keep it.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // never show the browser's banner on its own
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

/** The saved install prompt, if the browser offered one. Shown only when the user asks. */
export function useInstallPrompt(): { available: boolean; install: () => Promise<boolean> } {
  const available = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => deferred !== null,
    () => false,
  );
  return {
    available,
    install: async () => {
      if (!deferred) return false;
      const e = deferred;
      deferred = null;
      notify();
      await e.prompt();
      return (await e.userChoice).outcome === 'accepted';
    },
  };
}
