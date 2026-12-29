import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/layouts/AppShell';
import { LoginPage } from '@/pages/LoginPage';
import { WorkLogPage } from '@/pages/WorkLogPage';
import { DentalPage } from '@/pages/DentalPage';
import { CategoryPage } from '@/pages/CategoryPage';
import { SummaryPage } from '@/pages/SummaryPage';
import { SyncStatusPage } from '@/pages/SyncStatusPage';
import { PrintersStaffPage } from '@/pages/PrintersStaffPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { ProductionBoardPage } from '@/pages/ProductionBoardPage';
import { TasksPage } from '@/pages/TasksPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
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
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

function AppRoutes() {
  const { profile, loading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={!loading && profile ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route path="/" element={<ProtectedRoute><WorkLogPage /></ProtectedRoute>} />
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
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
