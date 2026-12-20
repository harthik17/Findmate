// ─── Route Definitions ────────────────────────────────────────────────────
// Protected routes (require auth) and public routes (login/register).
// Uses React Router v7 Navigate for redirect guards.

import React, { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FullPageLoader } from '../components/common/LoadingStates';

/** Wraps a route that requires authentication. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader message="Authenticating..." />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;

  return <>{children}</>;
}

/** Wraps public routes — redirects to dashboard if already authenticated. */
export function PublicRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return <FullPageLoader message="Loading..." />;
  if (user) return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
}

/** Wraps routes that require admin role. */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, userProfile, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader message="Verifying access..." />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (userProfile && userProfile.role !== 'admin') return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
}
