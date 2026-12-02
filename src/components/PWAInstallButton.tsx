import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

export const PWAInstallButton: React.FC<{ onOpenPlayStoreGuide?: () => void }> = ({
  onOpenPlayStoreGuide,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg bg-violet-600/15 border border-violet-500/35 px-3 py-1.5 text-xs font-semibold text-violet-600 dark:text-violet-300 hover:bg-violet-600/25 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500/50 transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 text-violet-500" />
        <span className="hidden sm:inline">{isIOS ? 'Install iOS' : 'Get App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121629] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Install AI Tool Hub App
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <p>1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                <p>3. Launch AI Tool Hub fullscreen from your home screen.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <p>
                  AI Tool Hub is a full Progressive Web App (PWA) configured for Android &amp; Google
                  Play Store Trusted Web Activity (TWA).
                </p>
                <p>
                  In Chrome/Android, tap the browser menu and select <strong>Install app</strong> or
                  <strong> Add to Home screen</strong>.
                </p>
              </div>
            )}
            <div className="mt-5 flex items-center justify-end gap-2">
              {onOpenPlayStoreGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setShowGuide(false);
                    onOpenPlayStoreGuide();
                  }}
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  Open Play Store Setup
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
      Offline Mode — Cached tools &amp; history are active.
    </div>
  );
};
