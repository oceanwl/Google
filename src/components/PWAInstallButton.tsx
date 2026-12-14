import {Download, Share, X} from 'lucide-react';
import React, {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'default' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'default'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 active:scale-[0.98] whitespace-nowrap shrink-0 ${
          variant === 'compact' ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white font-medium text-neutral-800 transition-colors hover:bg-neutral-50 active:scale-[0.98] whitespace-nowrap shrink-0 ${
          variant === 'compact' ? 'min-h-[40px] px-3 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Share className="h-4 w-4 text-amber-600" />
        {isIOS ? 'Add to Home Screen' : 'Install Guide'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-neutral-900">
                Install Google on iOS
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-neutral-700">
              <li>
                1. Open this app in <strong>Safari</strong> on your iPhone or iPad.
              </li>
              <li>
                2. Tap the <strong>Share</strong> icon in the bottom Safari toolbar.
              </li>
              <li>
                3. Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
              </li>
            </ol>
            <p className="mt-4 text-xs text-neutral-500">
              Once added, launching from your iPhone Home Screen opens full-screen without Safari toolbars.
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
