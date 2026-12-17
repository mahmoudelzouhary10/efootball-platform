'use client';

import { Download, Share, SquarePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useInstallPrompt } from '@/components/pwa';
import { Alert, Button, Card } from '@/components/ui';
import { useTranslations } from '@/lib/copy';

type Platform = 'ios' | 'android' | 'desktop';

function detect(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)) {
    return 'ios';
  }
  return /Android/.test(ua) ? 'android' : 'desktop';
}

/** How to install, for the device in hand. The browser's prompt opens only on a tap here. */
export function InstallGuide() {
  const t = useTranslations('pwa');
  const { available, install } = useInstallPrompt();
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setPlatform(detect());
    setStandalone(window.matchMedia('(display-mode: standalone)').matches);
  }, []);

  if (standalone || installed) return <Alert tone="success">{t('alreadyInstalled')}</Alert>;

  return (
    <>
      {available && (
        <Card className="flex flex-col items-start gap-3">
          <p>{t('promptBody')}</p>
          <Button onClick={async () => setInstalled(await install())}>
            <Download className="size-4" aria-hidden />
            {t('installButton')}
          </Button>
        </Card>
      )}
      <Card className={platform === 'ios' ? 'border-accent/50' : ''}>
        <h2 className="mb-3 text-lg font-semibold">{t('iosTitle')}</h2>
        <ol className="flex flex-col gap-2 text-sm">
          <li className="flex items-start gap-2">
            <Share className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('ios1')}
          </li>
          <li className="flex items-start gap-2">
            <SquarePlus className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('ios2')}
          </li>
          <li>{t('ios3')}</li>
        </ol>
        <p className="mt-3 text-xs text-ink-muted">{t('iosNotifications')}</p>
      </Card>
      <Card className={platform === 'android' ? 'border-accent/50' : ''}>
        <h2 className="mb-3 text-lg font-semibold">{t('androidTitle')}</h2>
        <ol className="list-decimal space-y-2 ps-5 text-sm">
          <li>{t('android1')}</li>
          <li>{t('android2')}</li>
        </ol>
      </Card>
      <Card className={platform === 'desktop' ? 'border-accent/50' : ''}>
        <h2 className="mb-3 text-lg font-semibold">{t('desktopTitle')}</h2>
        <p className="text-sm">{t('desktop1')}</p>
      </Card>
      <p className="text-sm text-ink-muted">{t('optional')}</p>
    </>
  );
}
