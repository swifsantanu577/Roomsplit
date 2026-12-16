import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Button, GlassCard } from './ui/primitives';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        toast.success('RoomSplit installed to your device');
      }
      return;
    }
    setShowGuide(true);
  };

  const guideModal = (
    <Dialog.Root open={showGuide} onOpenChange={setShowGuide}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#0D111A] p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center shrink-0">
                <Smartphone className="h-5 w-5 text-teal-400" />
              </div>
              <div>
                <Dialog.Title className="font-display text-lg font-bold text-white">
                  Install RoomSplit App
                </Dialog.Title>
                <Dialog.Description className="text-xs text-zinc-400">
                  {isIOS
                    ? 'Add RoomSplit to your iPhone or iPad Home Screen.'
                    : 'Launch RoomSplit full-screen like a native mobile app.'}
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close install instructions"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {isIOS ? (
            <ol className="mt-5 space-y-3 text-sm text-zinc-200">
              <li className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <Share className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>
                  1. Tap the <strong className="text-white">Share</strong> button in your Safari toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <PlusSquare className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
                <span>
                  2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>, then confirm.
                </span>
              </li>
            </ol>
          ) : (
            <div className="mt-5 space-y-3 text-sm text-zinc-300">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 space-y-1.5">
                <p className="font-medium text-white">Android / Chrome / Edge</p>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Open your browser menu (⋮) or address bar install icon and choose{' '}
                  <strong className="text-zinc-200">Install app</strong> or{' '}
                  <strong className="text-zinc-200">Add to Home screen</strong>.
                </p>
              </div>
            </div>
          )}

          <div className="mt-5">
            <Button variant="secondary" className="w-full" onClick={() => setShowGuide(false)}>
              Got it
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

  if (variant === 'card') {
    return (
      <>
        <GlassCard className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-teal-400/20">
          <div className="flex items-start gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center shrink-0">
              <Smartphone className="h-5 w-5 text-teal-400" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-display text-base font-bold text-white">Use RoomSplit as an App</h2>
              <p className="text-xs text-zinc-400">
                Install on your home screen for full-screen shopping entry and offline access.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleInstallClick}
            className="shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
          </Button>
        </GlassCard>
        {guideModal}
      </>
    );
  }

  // Compact header button: show when Chromium beforeinstallprompt is available or on iOS Safari
  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={handleInstallClick}
        aria-label="Install RoomSplit app"
      >
        <Download className="h-3.5 w-3.5 text-teal-400" />
        <span className="hidden sm:inline">{isIOS ? 'Add App' : 'Install App'}</span>
      </Button>
      {guideModal}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[68px] md:bottom-6 left-4 md:left-7 z-30 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-[#19140A]/95 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode · Showing cached ledger</span>
    </div>
  );
}
