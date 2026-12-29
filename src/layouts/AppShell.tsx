import React, { useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Box,
  ClipboardList,
  Cpu,
  LayoutDashboard,
  FolderSync,
  Gem,
  Kanban,
  Layers,
  ListTodo,
  LogOut,
  Menu,
  Search,
  Smile,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { AndroidAppButton } from '@/components/AndroidAppLink';
import { ThemeButton, ThemePicker } from '@/components/ThemeSwitch';
import { CONNECTION_META, useConnection } from '@/hooks/useConnection';
import { usePrinterAlerts } from '@/hooks/usePrinterAlerts';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Daily work',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/log', label: 'Work log', icon: ClipboardList },
      { to: '/board', label: 'Production board', icon: Kanban },
      { to: '/tasks', label: 'Shop tasks', icon: ListTodo },
    ],
  },
  {
    title: 'Departments',
    items: [
      { to: '/dental', label: 'Dental SLA', icon: Smile },
      { to: '/jewellery', label: 'Jewellery SLA', icon: Gem },
      { to: '/sla', label: 'Normal SLA', icon: Layers },
      { to: '/fdm', label: 'FDM printing', icon: Box },
    ],
  },
  {
    title: 'Manage',
    items: [
      { to: '/summary', label: 'Reports', icon: BarChart3 },
      { to: '/team', label: 'Printers & team', icon: Users },
      { to: '/sync', label: 'Folder sync', icon: FolderSync },
      { to: '/profile', label: 'Profile', icon: UserCircle },
    ],
  },
];

const MOBILE_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/log', label: 'Log', icon: ClipboardList },
  { to: '/board', label: 'Board', icon: Kanban },
  { to: '/team', label: 'Printers', icon: Cpu },
  { to: '/tasks', label: 'Tasks', icon: ListTodo },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {NAV_GROUPS.map((group) => (
        <div key={group.title}>
          <div className="px-3 pb-1.5 text-xs font-semibold text-slate-400">{group.title}</div>
          <div className="space-y-0.5">
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    isActive ? 'bg-active text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isLocalPreview, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const { state } = useConnection();
  usePrinterAlerts();

  const initials = useMemo(() => {
    const parts = (profile?.full_name || 'TV').trim().split(/\s+/);
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'TV';
  }, [profile?.full_name]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/log?q=${encodeURIComponent(q)}`);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-canvas text-slate-900">
      {isLocalPreview && (
        <div className="bg-inverse text-emerald-300 text-xs px-4 py-1.5 text-center">
          Local Preview Mode — Configure <code className="text-white">.env</code> with Supabase credentials.
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        {/* Clean Light White Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-surface border-r border-slate-200/80 shrink-0">
          <div className="h-18 px-5 flex items-center gap-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-[#fff] border border-slate-200/70 p-1.5 flex items-center justify-center shrink-0">
              <img src="/branding/techvue-logo-192.png" alt="TechVue" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight text-slate-900 truncate">TechVue</div>
              <div className="text-[11px] font-semibold text-[#65C449]">
                Prototyping Suite
              </div>
            </div>
          </div>

          <nav aria-label="Main" className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
            <NavLinks />
          </nav>

          <div className="p-4 border-t border-slate-100 space-y-3">
            <div className="rounded-2xl bg-canvas p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-inverse text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{profile?.full_name}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {profile?.staff_code} · {profile?.role}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => signOut()}
                title="Sign out"
                className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-surface transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Welcome Header matching reference mockup + Desktop Search Header */}
          <header className="bg-canvas/95 backdrop-blur-md px-4 sm:px-6 pt-4 pb-2 sticky top-0 z-30">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              {/* Mobile Greeting */}
              <div className="flex items-center gap-3 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="p-2 rounded-xl bg-surface shadow-sm border border-slate-200/60 text-slate-700"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div>
                  <div className="text-base font-extrabold text-slate-900 leading-tight">
                    {profile?.full_name || 'TechVue Prototyping'}
                  </div>
                </div>
              </div>

              {/* Desktop Greeting & Search */}
              <div className="hidden lg:flex items-center gap-4 flex-1">
                <div>
                  <div className="text-base font-extrabold text-slate-900 leading-tight">
                    {profile?.full_name}
                  </div>
                </div>
                <form onSubmit={handleSearch} className="flex-1 max-w-md relative ml-4">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search doctor, patient, customer, STL case..."
                    className="w-full pl-10 pr-4 py-2 text-sm bg-surface border border-slate-200/80 shadow-sm focus:border-[#4B8DF8] rounded-2xl outline-none transition-all"
                  />
                </form>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="hidden sm:block">
                  <ThemeButton />
                </div>
                <NavLink
                  to="/sync"
                  title={CONNECTION_META[state].detail}
                  className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-2xl bg-surface text-slate-700 border border-slate-200/80 shadow-sm hover:bg-slate-50 whitespace-nowrap"
                >
                  <span className={`w-2 h-2 rounded-full ${CONNECTION_META[state].dot}`} />
                  <span>{CONNECTION_META[state].label}</span>
                </NavLink>
                <NavLink
                  to="/profile"
                  className="w-10 h-10 rounded-full bg-inverse text-white text-xs font-bold flex items-center justify-center shadow-sm ring-2 ring-surface"
                  title="Profile"
                >
                  {initials}
                </NavLink>
              </div>
            </div>
          </header>

          <form onSubmit={handleSearch} className="lg:hidden relative mx-4 sm:mx-6 mt-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
            <input
              type="search"
              aria-label="Search all cases"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search all cases"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-surface border border-slate-200/80 rounded-2xl outline-none focus:border-blue-500"
            />
          </form>

          <main className="flex-1 px-4 sm:px-6 py-3 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-surface text-slate-900 flex flex-col z-10 h-full shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#fff] border border-slate-200 p-1">
                  <img src="/branding/techvue-logo-192.png" alt="TechVue" className="w-full h-full object-contain" />
                </div>
                <span className="font-bold text-sm">TechVue Prototyping</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Main" className="flex-1 p-3 space-y-5 overflow-y-auto">
              <NavLinks onNavigate={() => setMobileMenuOpen(false)} />
              <ThemePicker />
              <AndroidAppButton />
            </nav>
            <div className="p-4 border-t border-slate-100 flex items-center justify-between">
              <div className="text-xs">
                <div className="font-bold">{profile?.full_name}</div>
                <div className="text-slate-400">{profile?.staff_code}</div>
              </div>
              <button
                type="button"
                onClick={() => signOut()}
                className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean White Mobile Bottom Navigation Bar matching reference */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-surface/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-6px_24px_rgba(17,24,39,0.06)] z-30 pb-safe">
        <div className="grid grid-cols-5 h-16">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-blue-600' : 'text-slate-500 hover:text-slate-700'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`w-5 h-5 ${isActive ? 'scale-105' : ''}`} />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
