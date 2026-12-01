import { useState } from 'react';
import { MonitorDown, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <MonitorDown className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        Install App
      </button>

      <Modal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Install STUDY OS on Your Device"
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
          {isIOS ? (
            <div className="space-y-2">
              <p className="font-semibold text-slate-900 dark:text-white">
                On iPhone & iPad (Safari):
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                <li>
                  Tap the <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white"><Share className="w-3 h-3" /> Share</span> button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                </li>
                <li>Tap <strong className="text-slate-900 dark:text-white">Add</strong> to launch STUDY OS like a native app.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3 text-xs leading-relaxed">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white mb-1">
                  On Laptop / Desktop (Chrome or Edge):
                </p>
                <p>
                  Open the app in its standalone tab (outside preview frames) and click the{' '}
                  <strong className="text-slate-900 dark:text-white">Install</strong> icon in the right side of your browser&apos;s address bar.
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white mb-1">
                  On Android (Chrome):
                </p>
                <p>
                  Tap the browser menu (<strong className="text-slate-900 dark:text-white">⋮</strong>) and choose{' '}
                  <strong className="text-slate-900 dark:text-white">Install app</strong> or{' '}
                  <strong className="text-slate-900 dark:text-white">Add to Home screen</strong>.
                </p>
              </div>
            </div>
          )}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
