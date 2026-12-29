import { useState } from 'react';
import { LogOut, ShieldCheck, UserCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AndroidAppSection } from '@/components/AndroidAppLink';
import { ThemePicker } from '@/components/ThemeSwitch';
import { canNotify, desktopAlertsEnabled, setDesktopAlerts } from '@/hooks/usePrinterAlerts';
import { showToast } from '@/lib/toast';
import { formatIstDateTime } from '@/utils/dates';

export function ProfilePage() {
  const { profile, signOut } = useAuth();
  const [alertsOn, setAlertsOn] = useState(desktopAlertsEnabled);
  if (!profile) return null;

  const toggleAlerts = async () => {
    const enabled = await setDesktopAlerts(!alertsOn);
    if (!alertsOn && !enabled) showToast('error', 'Notifications are blocked. Allow them for this site in your browser settings.');
    setAlertsOn(enabled);
  };

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-ink">My Profile</h1>
        <p className="text-xs sm:text-sm text-slate-500">TechVue Prototyping account details.</p>
      </div>

      <div className="tv-card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-navy text-white flex items-center justify-center">
            <UserCircle className="w-7 h-7" />
          </div>
          <div>
            <div className="text-lg font-bold text-ink">{profile.full_name}</div>
            <div className="text-xs text-slate-500">{profile.email}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
          <div>
            <div className="text-slate-500">Staff Code</div>
            <div className="font-bold text-slate-900 mt-0.5">{profile.staff_code}</div>
          </div>
          <div>
            <div className="text-slate-500">Role</div>
            <div className="font-bold text-slate-900 mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {profile.role}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Department</div>
            <div className="font-semibold text-slate-900 mt-0.5">{profile.department}</div>
          </div>
          <div>
            <div className="text-slate-500">Last Login</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {formatIstDateTime(profile.last_login_at)}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-900">Appearance</span>
          <div className="w-64"><ThemePicker /></div>
        </div>

        {canNotify() && (
          <label className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4 cursor-pointer">
            <span>
              <span className="block text-sm font-semibold text-slate-900">Printer notifications</span>
              <span className="block text-xs text-slate-500">
                Tell me when a print finishes or fails while the app is open in another tab.
              </span>
            </span>
            <input type="checkbox" checked={alertsOn} onChange={() => void toggleAlerts()} className="w-5 h-5 accent-blue-600 shrink-0" />
          </label>
        )}

        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      <AndroidAppSection />
    </div>
  );
}
