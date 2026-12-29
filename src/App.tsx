import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/layouts/AppShell';
import { LoginPage } from '@/pages/LoginPage';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Toaster } from '@/components/Toaster';
import { showToast } from '@/lib/toast';

const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const WorkLogPage = lazy(() => import('@/pages/WorkLogPage').then((m) => ({ default: m.WorkLogPage })));
const DentalPage = lazy(() => import('@/pages/DentalPage').then((m) => ({ default: m.DentalPage })));
const CategoryPage = lazy(() => import('@/pages/CategoryPage').then((m) => ({ default: m.CategoryPage })));
const SummaryPage = lazy(() => import('@/pages/SummaryPage').then((m) => ({ default: m.SummaryPage })));
const SyncStatusPage = lazy(() => import('@/pages/SyncStatusPage').then((m) => ({ default: m.SyncStatusPage })));
const PrintersStaffPage = lazy(() => import('@/pages/PrintersStaffPage').then((m) => ({ default: m.PrintersStaffPage })));
const ProfilePage = lazy(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const ProductionBoardPage = lazy(() => import('@/pages/ProductionBoardPage').then((m) => ({ default: m.ProductionBoardPage })));
const TasksPage = lazy(() => import('@/pages/TasksPage').then((m) => ({ default: m.TasksPage })));

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // Refresh failures keep showing the last data; the connection badge covers those
      if (query.state.data === undefined && navigator.onLine) {
        showToast('error', `Could not load data: ${error.message}`);
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 2,
      // A phone coming back from sleep should not show an hour-old list
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
  },
});
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading, needsRetry, error, refreshProfile } = useAuth();
  const { pathname } = useLocation();
  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F6F8FB]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-[#040A2B] border-t-transparent animate-spin" />
          <div className="text-sm font-medium text-slate-600">Loading TechVue Prototyping...</div>
        </div>
      </div>
    );
  }
  if (!profile && needsRetry) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F4F6FA] p-6">
        <div role="alert" className="tv-card p-6 max-w-sm text-center space-y-3">
          <h1 className="text-lg font-bold text-slate-900">Can't connect</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <button type="button" onClick={() => void refreshProfile()} className="tv-btn-primary px-4 py-2 rounded-xl text-sm font-semibold">
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  return (
    <AppShell>
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<div className="py-16 text-center text-sm text-slate-500">Loading…</div>}>
          {children}
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  );
}

function AppRoutes() {
  const { profile, loading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={!loading && profile ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/log" element={<ProtectedRoute><WorkLogPage /></ProtectedRoute>} />
      <Route path="/dental" element={<ProtectedRoute><DentalPage /></ProtectedRoute>} />
      <Route path="/jewellery" element={<ProtectedRoute><CategoryPage category="SLA_JEWELLERY" /></ProtectedRoute>} />
      <Route path="/fdm" element={<ProtectedRoute><CategoryPage category="FDM" /></ProtectedRoute>} />
      <Route path="/sla" element={<ProtectedRoute><CategoryPage category="SLA_NORMAL" /></ProtectedRoute>} />
      <Route path="/board" element={<ProtectedRoute><ProductionBoardPage /></ProtectedRoute>} />
      <Route path="/tasks" element={<ProtectedRoute><TasksPage /></ProtectedRoute>} />
      <Route path="/summary" element={<ProtectedRoute><SummaryPage /></ProtectedRoute>} />
      <Route path="/sync" element={<ProtectedRoute><SyncStatusPage /></ProtectedRoute>} />
      <Route path="/team" element={<ProtectedRoute><PrintersStaffPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
