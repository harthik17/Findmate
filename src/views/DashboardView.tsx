// ─── Dashboard View ────────────────────────────────────────────────────────
// Real-time feed of Lost & Found reports with AI match scoring.
// Uses onSnapshot() for live updates + client-side cosine similarity.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search, Filter, Radar, TrendingUp, Package, Users, Cpu,
  RefreshCw, MapPin, Plus, SlidersHorizontal, Map, LayoutGrid,
} from 'lucide-react';
import { reportsRepo } from '../services/firestoreRepo';
import { findTopMatches, AI_MATCH_THRESHOLD } from '../services/geminiService';
import { ReportCard } from '../components/common/ReportCard';
import { SkeletonCard } from '../components/common/LoadingStates';
import { DashboardMap } from '../components/maps/MapComponents';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import type { Report, AIMatchResult } from '../types';
import { cn, REPORT_CATEGORIES } from '../utils/helpers';
import toast from 'react-hot-toast';

type FilterType = 'all' | 'lost' | 'found';

export default function DashboardView() {
  const { userProfile } = useAuth();
  const { openChatWithUser } = useChat();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [filterCategory, setFilterCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [aiMatches, setAiMatches] = useState<Record<string, AIMatchResult>>({});
  const [matchingInProgress, setMatchingInProgress] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // Real-time report subscription
  useEffect(() => {
    setLoading(true);
    const unsub = reportsRepo.onSnapshot(
      filterType !== 'all' ? { type: filterType as 'lost' | 'found' } : {},
      (updatedReports) => {
        setReports(updatedReports);
        setLoading(false);
      }
    );
    return unsub;
  }, [filterType]);

  // Focus search input if routed via search button
  useEffect(() => {
    if (searchParams.get('focusSearch') === 'true') {
      const timer = setTimeout(() => {
        const input = document.getElementById('dashboard-search');
        if (input) {
          input.focus();
          searchParams.delete('focusSearch');
          setSearchParams(searchParams, { replace: true });
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [searchParams, setSearchParams]);

  // AI Match Engine: run cosine similarity in the background
  const runAIMatching = useCallback(async () => {
    if (reports.length < 2) return;
    setMatchingInProgress(true);

    try {
      const lostReports = reports.filter((r) => r.type === 'lost' && r.embedding?.length > 0);
      const foundReports = reports.filter((r) => r.type === 'found' && r.embedding?.length > 0);

      const newMatches: Record<string, AIMatchResult> = {};

      // For each lost report, find top matching found reports
      for (const lostReport of lostReports) {
        const matches = findTopMatches(
          lostReport.embedding,
          foundReports as unknown as Array<{ reportId: string; embedding: number[]; [key: string]: unknown }>,
          5
        );
        matches.forEach(({ reportId, confidenceScore, isHighConfidence }) => {
          if (isHighConfidence) {
            const foundReport = foundReports.find((r) => r.reportId === reportId);
            if (foundReport) {
              newMatches[reportId] = {
                report: lostReport,
                confidenceScore,
                isHighConfidence,
              };
            }
          }
        });
      }

      setAiMatches(newMatches);
    } finally {
      setMatchingInProgress(false);
    }
  }, [reports]);

  useEffect(() => {
    if (reports.length > 0) {
      // Debounce matching to avoid thrashing
      const timer = setTimeout(runAIMatching, 1500);
      return () => clearTimeout(timer);
    }
  }, [reports, runAIMatching]);

  // Filter & search reports client-side
  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (filterCategory && r.category !== filterCategory) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.location.addressName.toLowerCase().includes(q)
      );
    });
  }, [reports, filterCategory, searchQuery]);

  // Stats
  const stats = useMemo(() => ({
    total: reports.length,
    lost: reports.filter((r) => r.type === 'lost').length,
    found: reports.filter((r) => r.type === 'found').length,
    resolved: reports.filter((r) => r.status === 'Resolved').length,
    highMatches: Object.values(aiMatches).filter((m) => m.isHighConfidence).length,
  }), [reports, aiMatches]);

  const handleView = (report: Report) => navigate(`/report/${report.reportId}`);

  const handleChat = async (report: Report) => {
    try {
      const chatId = await openChatWithUser(report.reporterId);
      navigate(`/chats/${chatId}`);
    } catch {
      toast.error('Failed to open chat');
    }
  };

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto">
      {/* ─── Welcome Banner ─────────────────────────────────────────── */}
      <div className="mb-6 animate-fade-in">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-white font-black text-2xl lg:text-3xl tracking-tight">
              Hey, <span className="text-white underline decoration-zinc-700">{userProfile?.name?.split(' ')[0] || 'there'}</span>
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              {stats.total} active reports · {stats.highMatches} AI matches detected
            </p>
          </div>
          <button
            id="dashboard-new-report-btn"
            className="btn-primary gap-2"
            onClick={() => navigate('/report/new')}
          >
            <Plus size={16} />
            New Report
          </button>
        </div>
      </div>

      {/* ─── Stats Row ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total Reports', value: stats.total, icon: Package, color: 'text-zinc-500' },
          { label: 'Lost Items', value: stats.lost, icon: Radar, color: 'text-zinc-400' },
          { label: 'Found Items', value: stats.found, icon: TrendingUp, color: 'text-white' },
          { label: 'AI Matches', value: stats.highMatches, icon: Cpu, color: 'text-white' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="cyber-card p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-slate-500 text-xs font-medium">{label}</span>
              <Icon size={16} className={color} />
            </div>
            <p className={cn('text-2xl font-black', color)}>{value}</p>
          </div>
        ))}
      </div>

      {/* ─── Search & Filter Bar ────────────────────────────────────── */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            id="dashboard-search"
            type="search"
            className="cyber-input pl-9 h-10 text-sm"
            placeholder="Search items, locations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Filter toggle */}
        <button
          id="dashboard-filter-btn"
          className={cn('btn-ghost h-10 px-3 gap-2 border border-transparent', showFilters && 'text-white bg-zinc-900 border-zinc-800')}
          onClick={() => setShowFilters((v) => !v)}
        >
          <SlidersHorizontal size={15} />
          Filters
        </button>

        {/* View Mode Toggle */}
        <div className="flex bg-black border border-zinc-900 rounded-lg p-0.5 h-10">
          <button
            id="view-mode-list-btn"
            className={cn(
              'flex items-center gap-1.5 px-3 rounded text-xs font-semibold transition-all',
              viewMode === 'list'
                ? 'bg-zinc-900 text-white border border-zinc-850'
                : 'text-zinc-505 hover:text-white'
            )}
            onClick={() => setViewMode('list')}
            title="List View"
          >
            <LayoutGrid size={14} />
            List
          </button>
          <button
            id="view-mode-map-btn"
            className={cn(
              'flex items-center gap-1.5 px-3 rounded text-xs font-semibold transition-all',
              viewMode === 'map'
                ? 'bg-zinc-900 text-white border border-zinc-850'
                : 'text-zinc-505 hover:text-white'
            )}
            onClick={() => setViewMode('map')}
            title="Map View"
          >
            <Map size={14} />
            Map
          </button>
        </div>

        {/* AI matching indicator */}
        {matchingInProgress && (
          <div className="flex items-center gap-2 px-3 h-10 cyber-card text-xs text-white">
            <Cpu size={13} className="animate-pulse" />
            Matching...
          </div>
        )}
      </div>

      {/* ─── Filter Chips ─────────────────────────────────────────────── */}
      {showFilters && (
        <div className="cyber-card p-4 mb-4 space-y-3 animate-fade-in">
          {/* Type filter */}
          <div>
            <p className="cyber-label">Type</p>
            <div className="flex gap-2 flex-wrap">
              {(['all', 'lost', 'found'] as const).map((t) => (
                <button
                  key={t}
                  id={`filter-type-${t}`}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all border',
                    filterType === t
                      ? t === 'lost'
                        ? 'bg-zinc-800 text-zinc-200 border-zinc-705'
                        : t === 'found'
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 text-white border-zinc-800'
                      : 'bg-zinc-950 text-zinc-500 border-zinc-900 hover:bg-zinc-900'
                  )}
                  onClick={() => setFilterType(t)}
                >
                  {t === 'all' ? 'All Types' : t === 'lost' ? '● Lost' : '◆ Found'}
                </button>
              ))}
            </div>
          </div>

          {/* Category filter */}
          <div>
            <p className="cyber-label">Category</p>
            <div className="flex gap-2 flex-wrap">
              <button
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border',
                  !filterCategory
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-950 text-zinc-500 border-zinc-900 hover:bg-zinc-900'
                )}
                onClick={() => setFilterCategory('')}
              >
                All
              </button>
              {REPORT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border',
                    filterCategory === cat
                      ? 'bg-white text-black border-white'
                      : 'bg-zinc-950 text-zinc-500 border-zinc-900 hover:bg-zinc-900'
                  )}
                  onClick={() => setFilterCategory(filterCategory === cat ? '' : cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── Report Grid / Map ─────────────────────────────────────────── */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} lines={3} />)}
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
            <Package size={28} className="text-slate-600" />
          </div>
          <p className="text-slate-400 font-semibold">No reports found</p>
          <p className="text-slate-600 text-sm mt-1">
            {searchQuery ? 'Try a different search term' : 'Be the first to report a lost or found item!'}
          </p>
          <button
            className="btn-primary mt-4 gap-2"
            onClick={() => navigate('/report/new')}
          >
            <Plus size={16} />
            Create Report
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <div className="animate-fade-in">
          <DashboardMap
            reports={filteredReports}
            onViewReport={(id) => navigate(`/report/${id}`)}
            onChatWithReporter={handleChat}
            currentUserId={userProfile?.uid}
            height="500px"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredReports.map((report) => (
            <ReportCard
              key={report.reportId}
              report={report}
              matchResult={aiMatches[report.reportId]}
              onView={handleView}
              onChat={handleChat}
            />
          ))}
        </div>
      )}
    </div>
  );
}
