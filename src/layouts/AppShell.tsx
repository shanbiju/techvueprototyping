import React, { useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Box,
  ClipboardList,
  Cpu,
  FolderSync,
  Gem,
  Layers,
  LogOut,
  Menu,
  Search,
  Smile,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Daily Work Log', icon: ClipboardList },
  { to: '/dental', label: 'SLA Dental Arch', icon: Smile },
  { to: '/jewellery', label: 'Jewellery SLA', icon: Gem },
  { to: '/fdm', label: 'FDM Printing', icon: Box },
  { to: '/sla', label: 'Normal SLA', icon: Layers },
  { to: '/summary', label: 'Monthly Summary', icon: BarChart3 },
  { to: '/sync', label: 'Folder Sync', icon: FolderSync },
  { to: '/team', label: 'Printers & Team', icon: Users },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isLocalPreview, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => !item.adminOnly || profile?.role === 'ADMIN'),
    [profile?.role],
  );

  const mobileBottomNav = useMemo(
    () => [
      { to: '/', label: 'Work Log', icon: ClipboardList },
      { to: '/dental', label: 'Dental', icon: Smile },
      { to: '/jewellery', label: 'Jewel', icon: Gem },
      { to: '/summary', label: 'Summary', icon: BarChart3 },
      { to: '/sync', label: 'Sync', icon: FolderSync },
    ],
    [],
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/?q=${encodeURIComponent(q)}`);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--tv-surface-canvas)] text-[var(--tv-text-primary)]">
      {isLocalPreview && (
        <div className="bg-[#040A2B] text-emerald-300 text-xs px-4 py-1.5 text-center border-b border-white/10">
          Local Preview Mode — Configure <code className="text-white">.env</code> with Supabase credentials for shared production persistence.
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#040A2B] text-white shrink-0">
          <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
            <div className="w-9 h-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <img src="/branding/techvue-logo.png" alt="TechVue" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight truncate">TechVue Prototyping</div>
              <div className="text-[11px] text-emerald-400 font-medium">
                {profile?.role === 'ADMIN' ? 'Admin Portal' : '3D Production Log'}
              </div>
            </div>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#009A3E] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Auto Folder Sync Ready</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{profile?.full_name}</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {profile?.staff_code} · {profile?.role}
                </div>
              </div>
              <button
                type="button"
                onClick={() => signOut()}
                title="Sign out"
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
            <div className="flex items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2">
                <img src="/branding/techvue-logo.png" alt="TechVue" className="w-7 h-7 object-contain" />
                <span className="font-bold text-sm text-[#040A2B]">TechVue Prototyping</span>
              </div>
            </div>

            <form onSubmit={handleSearch} className="hidden sm:flex items-center flex-1 max-w-md relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor, patient, customer, STL case..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-100 border border-transparent focus:border-[#0047B3] focus:bg-white rounded-xl outline-none transition-all"
              />
            </form>

            <div className="flex items-center gap-2 sm:gap-3">
              <NavLink
                to="/sync"
                className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
              >
                <FolderSync className="w-3.5 h-3.5" />
                <span>G:\Sreehari Sync</span>
              </NavLink>
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-xs font-semibold text-slate-800">{profile?.full_name}</span>
                <span className="text-[11px] text-slate-500">{profile?.staff_code}</span>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-[#040A2B] text-white flex flex-col z-10 h-full">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white p-1">
                  <img src="/branding/techvue-logo.png" alt="TechVue" className="w-full h-full object-contain" />
                </div>
                <span className="font-bold text-sm">TechVue Prototyping</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                        isActive ? 'bg-[#009A3E] text-white' : 'text-slate-300 hover:bg-white/10'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 flex items-center justify-between">
              <div className="text-xs">
                <div className="font-semibold">{profile?.full_name}</div>
                <div className="text-slate-400">{profile?.staff_code}</div>
              </div>
              <button
                type="button"
                onClick={() => signOut()}
                className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 pb-safe">
        <div className="grid grid-cols-5 h-16">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                    isActive ? 'text-[#0047B3]' : 'text-slate-500'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
