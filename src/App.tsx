// ─── App Root ──────────────────────────────────────────────────────────────
// Application entry: providers, router, and all route definitions.

import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { ChatProvider } from './context/ChatContext';
import { AppLayout } from './components/layout/AppLayout';
import { FullPageLoader } from './components/common/LoadingStates';
import { ProtectedRoute, PublicRoute, AdminRoute } from './routes/guards';
import { ChatListView, ChatRoomView } from './views/ChatView';

// Lazy-load heavy views for code splitting
const AuthView = lazy(() => import('./views/AuthView'));
const DashboardView = lazy(() => import('./views/DashboardView'));
const ReportFormView = lazy(() => import('./views/ReportFormView'));
const ReportDetailView = lazy(() => import('./views/ReportDetailView'));
const ProfileView = lazy(() => import('./views/ProfileView'));
const AdminPanelView = lazy(() => import('./views/AdminPanelView'));

const fallback = <FullPageLoader />;

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ChatProvider>
          <Suspense fallback={fallback}>
            <Routes>
              {/* ── Public Routes ──────────────────────────────────────── */}
              <Route
                path="/login"
                element={
                  <PublicRoute>
                    <AuthView />
                  </PublicRoute>
                }
              />

              {/* ── Protected Routes inside AppLayout ──────────────────── */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Suspense fallback={fallback}><DashboardView /></Suspense>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/report/new"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Suspense fallback={fallback}><ReportFormView /></Suspense>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/report/:reportId"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Suspense fallback={fallback}><ReportDetailView /></Suspense>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/chats"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <ChatListView />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/chats/:chatId"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <ChatRoomView />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Suspense fallback={fallback}><ProfileView /></Suspense>
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AppLayout>
                      <Suspense fallback={fallback}><AdminPanelView /></Suspense>
                    </AppLayout>
                  </AdminRoute>
                }
              />

              {/* Catch-all → redirect to dashboard */}
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>

          {/* ── Toast Notifications ──────────────────────────────────── */}
          <Toaster
            position="top-center"
            gutter={8}
            toastOptions={{
              duration: 3500,
              style: {
                background: '#09090b',
                color: '#ffffff',
                border: '1px solid #27272a',
                borderRadius: '8px',
                fontSize: '14px',
                fontFamily: 'Inter, sans-serif',
                boxShadow: '0 4px 20px rgba(0,0,0,0.6)',
                maxWidth: '380px',
              },
              success: {
                iconTheme: { primary: '#ffffff', secondary: '#000000' },
              },
              error: {
                iconTheme: { primary: '#ef4444', secondary: '#ffffff' },
              },
            }}
          />
        </ChatProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
