// ─── useReports Hook ──────────────────────────────────────────────────────
// Fetches reports using cache-first strategy, with optional filters.

import { useState, useEffect } from 'react';
import { reportsRepo } from '../services/firestoreRepo';
import type { Report } from '../types';

interface UseReportsOptions {
  type?: 'lost' | 'found';
  reporterId?: string;
  realtime?: boolean;
}

interface UseReportsResult {
  reports: Report[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useReports(options: UseReportsOptions = {}): UseReportsResult {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const { type, reporterId, realtime = false } = options;

  useEffect(() => {
    setLoading(true);
    setError(null);

    if (realtime) {
      const unsub = reportsRepo.onSnapshot({ type }, (data) => {
        setReports(data);
        setLoading(false);
      });
      return unsub;
    }

    const filters: Parameters<typeof reportsRepo.list>[0] = {};
    if (type) filters.type = type;
    if (reporterId) filters.reporterId = reporterId;

    reportsRepo
      .list(filters)
      .then((data) => {
        setReports(data);
      })
      .catch((err: Error) => {
        setError(err.message);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [type, reporterId, realtime, refreshKey]);

  return {
    reports,
    loading,
    error,
    refresh: () => setRefreshKey((k) => k + 1),
  };
}
