import React, { useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Box,
  ClipboardList,
  Cpu,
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
  { to: '/board', label: 'Production Board', icon: Kanban },
  { to: '/tasks', label: 'Shop Tasks', icon: ListTodo },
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
      { to: '/', label: 'Home', icon: ClipboardList },
      { to: '/dental', label: 'Dental', icon: Smile },
      { to: '/team', label: 'Printers', icon: Cpu },
      { to: '/summary', label: 'Reports', icon: BarChart3 },
      { to: '/profile', label: 'Profile', icon: UserCircle },
    ],
    [],
  );

  const initials = useMemo(() => {
    const parts = (profile?.full_name || 'TV').trim().split(/\s+/);
    return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'TV';
  }, [profile?.full_name]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/?q=${encodeURIComponent(q)}`);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F4F6FA] text-slate-900">
      {isLocalPreview && (
        <div className="bg-slate-900 text-emerald-300 text-xs px-4 py-1.5 text-center">
          Local Preview Mode — Configure <code className="text-white">.env</code> with Supabase credentials.
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        {/* Clean Light White Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200/80 shrink-0">
          <div className="h-18 px-5 flex items-center gap-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-slate-50 border border-slate-200/70 p-1.5 flex items-center justify-center shrink-0">
              <img src="/branding/techvue-logo.png" alt="TechVue" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm tracking-tight text-slate-900 truncate">TechVue</div>
              <div className="text-[11px] font-semibold text-[#65C449]">
                Prototyping Suite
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
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-[#4B8DF8] text-white shadow-sm shadow-blue-500/20'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-100 space-y-3">
            <div className="rounded-2xl bg-[#F4F6FA] p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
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
                className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-white transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Welcome Header matching reference mockup + Desktop Search Header */}
          <header className="bg-[#F4F6FA]/95 backdrop-blur-md px-4 sm:px-6 pt-4 pb-2 sticky top-0 z-30">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              {/* Mobile Greeting */}
              <div className="flex items-center gap-3 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="p-2 rounded-xl bg-white shadow-sm border border-slate-200/60 text-slate-700"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Welcome Back
                  </div>
                  <div className="text-base font-extrabold text-slate-900 leading-tight">
                    {profile?.full_name || 'TechVue Prototyping'}
                  </div>
                </div>
              </div>

              {/* Desktop Greeting & Search */}
              <div className="hidden lg:flex items-center gap-4 flex-1">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Welcome Back
                  </div>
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
                    className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200/80 shadow-sm focus:border-[#4B8DF8] rounded-2xl outline-none transition-all"
                  />
                </form>
              </div>

              <div className="flex items-center gap-2.5">
                <NavLink
                  to="/sync"
                  className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-2xl bg-white text-slate-700 border border-slate-200/80 shadow-sm hover:bg-slate-50"
                >
                  <FolderSync className="w-3.5 h-3.5 text-[#65C449]" />
                  <span>G:\ Sync Live</span>
                </NavLink>
                <NavLink
                  to="/profile"
                  className="w-10 h-10 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shadow-sm ring-2 ring-white"
                  title="Profile"
                >
                  {initials}
                </NavLink>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 sm:px-6 py-3 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-white text-slate-900 flex flex-col z-10 h-full shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 p-1">
                  <img src="/branding/techvue-logo.png" alt="TechVue" className="w-full h-full object-contain" />
                </div>
                <span className="font-bold text-sm">TechVue Prototyping</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-400">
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
                      `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold ${
                        isActive ? 'bg-[#4B8DF8] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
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
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-6px_24px_rgba(17,24,39,0.06)] z-30 pb-safe">
        <div className="grid grid-cols-5 h-16">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                    isActive ? 'text-[#EB5058]' : 'text-slate-400 hover:text-slate-700'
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
