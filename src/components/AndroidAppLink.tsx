import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { APK_URL, detectPlatform } from '@/utils/platform';

const DISMISSED_KEY = 'tv-android-banner-dismissed';

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function DownloadLink({ className }: { className: string }) {
  return (
    <a href={APK_URL} download="TechVue-Prototyping.apk" className={className}>
      <Download className="w-4 h-4 shrink-0" /> Download Android app
    </a>
  );
}

/** Plain download button. Shown only in a browser on an Android phone. */
export function AndroidAppButton() {
  if (detectPlatform() !== 'android-web') return null;
  return (
    <DownloadLink className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl text-sm font-semibold bg-surface border border-slate-200 text-slate-800 hover:bg-slate-50" />
  );
}

/** Dashboard banner for Android browsers; stays hidden once closed. */
export function AndroidAppBanner() {
  const [hidden, setHidden] = useState(() => detectPlatform() !== 'android-web' || wasDismissed());
  if (hidden) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Private browsing: it will simply show again next time
    }
  };
  return (
    <div className="tv-card p-3 flex items-center gap-3">
      <img src="/branding/techvue-logo-192.png" alt="" className="w-10 h-10 object-contain shrink-0 rounded-lg bg-[#fff]" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-bold text-slate-900">Get the Android app</div>
        <a href={APK_URL} download="TechVue-Prototyping.apk" className="text-sm font-semibold text-blue-700 underline">Download APK</a>
      </div>
      <button type="button" onClick={dismiss} aria-label="Close" className="p-2 rounded-xl text-slate-500 hover:bg-slate-100">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

/** Profile section. Also on desktop, so the file can be passed on to a phone. */
export function AndroidAppSection() {
  const platform = detectPlatform();
  if (platform === 'android-app' || platform === 'ios') return null;
  return (
    <div className="tv-card p-6 space-y-3">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Android app</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          For phones with Android 10 or newer. Open the downloaded file on the phone. Android may first ask you to allow
          installs from your browser.
        </p>
      </div>
      <DownloadLink className="tv-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold" />
    </div>
  );
}
