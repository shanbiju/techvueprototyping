import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, Layers } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AndroidAppButton } from '@/components/AndroidAppLink';

export function LoginPage() {
  const { signIn, isLocalPreview, error: authContextError } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = error || authContextError;

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[#F6F8FB]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#040A2B] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#009A3E]/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 w-96 h-96 rounded-full bg-[#0047B3]/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-md">
            <img src="/branding/techvue-logo-192.png" alt="TechVue Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">TechVue Prototyping</h1>
            <p className="text-xs text-emerald-400 font-medium">Daily 3D Printing &amp; STL Production Log</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-3xl font-bold leading-tight">
            Automatic daily tracking for FDM, Normal SLA, Dental &amp; Jewellery.
          </h2>
          <p className="text-slate-300 text-sm leading-relaxed">
            Synced automatically from your production folders — counting Upper/Lower dental trays, Templates (T), jewellery designs, and FDM/SLA parts without manual entry.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-emerald-400 font-semibold text-sm flex items-center gap-1.5">
                <Layers className="w-4 h-4" /> Smart STL Counter
              </div>
              <div className="text-xs text-slate-300 mt-1">Auto-parses Lower/Upper ranges &amp; T templates</div>
            </div>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <div className="text-sky-400 font-semibold text-sm">Zero Extra Clicks</div>
              <div className="text-xs text-slate-300 mt-1">Cases log automatically by folder date</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Isolated Prototyping Portal · Separate login from TechVue Sales</span>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex flex-col items-center text-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-white p-2 shadow-sm border border-slate-200 mb-3">
              <img src="/branding/techvue-logo-192.png" alt="TechVue Logo" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-2xl font-bold text-[#040A2B]">TechVue Prototyping</h1>
            <p className="text-xs text-slate-500 mt-0.5">Daily 3D Printing Work Log</p>
          </div>

          <div className="tv-card p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#040A2B]">Sign in to Prototyping</h2>
              <p className="text-sm text-slate-500 mt-1">
                Authorized TechVue Prototyping accounts only.
              </p>
            </div>

            {displayError && (
              <div role="alert" className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {displayError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="proto@techvue.in"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-[#0047B3] focus:ring-2 focus:ring-[#0047B3]/20 outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-[#0047B3] focus:ring-2 focus:ring-[#0047B3]/20 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full tv-btn-primary py-2.5 rounded-xl font-semibold text-sm disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            {isLocalPreview && (
              <div className="mt-5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                <div className="font-semibold text-slate-800">Local Preview Demo Accounts:</div>
                <div>Admin: <code>protoadmin@techvue.local</code> / <code>Proto@Admin2026</code></div>
                <div>Operator: <code>operator@techvue.local</code> / <code>Proto@Staff2026</code></div>
              </div>
            )}
          </div>
          <div className="mt-4">
            <AndroidAppButton />
          </div>
        </div>
      </div>
    </div>
  );
}
