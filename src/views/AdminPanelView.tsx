// ─── Admin Panel View ─────────────────────────────────────────────────────
// Administrator dashboard: manage users, view all reports, export data.
// Accessible only to users with role === 'admin'.

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, Package, CheckCircle, Trash2, ShieldBan, ShieldCheck,
  BarChart2, Activity, AlertTriangle, RefreshCw, Eye, Plus,
} from 'lucide-react';
import { usersRepo, reportsRepo, mockDatabaseService } from '../services/firestoreRepo';
import { isMockMode } from '../services/firebase';
import { SkeletonRow, SkeletonCard } from '../components/common/LoadingStates';
import { ConfirmModal } from '../components/common/Modal';
import { useAuth } from '../context/AuthContext';
import type { UserProfile, Report } from '../types';
import { cn, timeAgo, formatDate, CATEGORY_EMOJI, STATUS_CLASS, getAvatarUrl } from '../utils/helpers';
import toast from 'react-hot-toast';

type AdminTab = 'overview' | 'users' | 'reports';

export default function AdminPanelView() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [blockTarget, setBlockTarget] = useState<UserProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Report | null>(null);
  const [processing, setProcessing] = useState(false);

  // Guard: non-admins can't see this
  useEffect(() => {
    if (!isAdmin) navigate('/dashboard');
  }, [isAdmin, navigate]);

  // Load data based on tab
  useEffect(() => {
    if (tab === 'users') {
      setLoading(true);
      usersRepo.list().then((u) => { setUsers(u); setLoading(false); });
    } else if (tab === 'reports') {
      setLoading(true);
      reportsRepo.list().then((r) => { setReports(r); setLoading(false); });
    }
  }, [tab]);

  // ─── Stats ────────────────────────────────────────────────────────────────

  const handleToggleBlock = async () => {
    if (!blockTarget) return;
    setProcessing(true);
    try {
      const newStatus = blockTarget.status === 'blocked' ? 'active' : 'blocked';
      await usersRepo.update(blockTarget.uid, { status: newStatus });
      setUsers((prev) =>
        prev.map((u) => u.uid === blockTarget.uid ? { ...u, status: newStatus } : u)
      );
      toast.success(`User ${newStatus === 'blocked' ? 'blocked' : 'unblocked'}`);
    } catch {
      toast.error('Failed to update user status');
    } finally {
      setProcessing(false);
      setBlockTarget(null);
    }
  };

  const handleDeleteReport = async () => {
    if (!deleteTarget) return;
    setProcessing(true);
    try {
      await reportsRepo.delete(deleteTarget.reportId);
      setReports((prev) => prev.filter((r) => r.reportId !== deleteTarget.reportId));
      toast.success('Report deleted');
    } catch {
      toast.error('Failed to delete report');
    } finally {
      setProcessing(false);
      setDeleteTarget(null);
    }
  };

  const handleArchiveReport = async (report: Report) => {
    try {
      await reportsRepo.update(report.reportId, { status: 'Archived' });
      setReports((prev) =>
        prev.map((r) => r.reportId === report.reportId ? { ...r, status: 'Archived' } : r)
      );
      toast.success('Report archived');
    } catch {
      toast.error('Failed to archive report');
    }
  };

  const statsData = [
    { label: 'Total Users', value: users.length, icon: Users, color: 'text-[#00E6FF]' },
    { label: 'Total Reports', value: reports.length, icon: Package, color: 'text-slate-400' },
    { label: 'Active', value: users.filter((u) => u.status === 'active').length, icon: Activity, color: 'text-emerald-400' },
    { label: 'Blocked', value: users.filter((u) => u.status === 'blocked').length, icon: ShieldBan, color: 'text-[#FF0055]' },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 lg:p-6 animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <h1 className="text-white font-black text-2xl">Admin Panel</h1>
        </div>
        <p className="text-slate-500 text-sm">Manage FindMate users and content</p>
      </div>

      {/* Tab nav */}
      <div className="flex gap-1 bg-[#0A0E17] rounded-xl p-1 mb-6 w-fit">
        {(['overview', 'users', 'reports'] as AdminTab[]).map((t) => (
          <button
            key={t}
            id={`admin-tab-${t}`}
            className={cn(
              'px-4 py-2 rounded-lg text-sm font-semibold capitalize transition-all',
              tab === t
                ? 'bg-[#161F30] text-white border border-slate-700'
                : 'text-slate-500 hover:text-slate-300'
            )}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ─── Overview Tab ──────────────────────────────────────────────── */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {statsData.map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="cyber-card p-4">
                <div className="flex justify-between mb-2">
                  <span className="text-slate-500 text-xs">{label}</span>
                  <Icon size={15} className={color} />
                </div>
                <p className={cn('text-2xl font-black', color)}>{value}</p>
              </div>
            ))}
          </div>

          <div className="cyber-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart2 size={16} className="text-[#00E6FF]" />
              <p className="text-white font-bold">Quick Actions</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                className="btn-secondary text-sm h-11"
                onClick={() => setTab('users')}
              >
                <Users size={15} />
                Manage Users
              </button>
              <button
                className="btn-secondary text-sm h-11"
                onClick={() => setTab('reports')}
              >
                <Package size={15} />
                Manage Reports
              </button>
            </div>
          </div>

          {isMockMode && (
            <div className="cyber-card p-5 border-amber-500/20">
              <div className="flex items-center gap-2 mb-4">
                <RefreshCw size={16} className="text-amber-400" />
                <p className="text-white font-bold">Mock Mode Developer Tools</p>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  Dev Only
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  id="mock-seed-btn"
                  className="btn-secondary border-amber-500 text-amber-400 hover:bg-amber-500/10 text-sm h-11"
                  onClick={() => {
                    mockDatabaseService.reset();
                    toast.success('Reset database to default seed data');
                  }}
                >
                  <RefreshCw size={15} />
                  Seed Default Data
                </button>
                <button
                  id="mock-generate-btn"
                  className="btn-secondary border-emerald-500 text-emerald-400 hover:bg-emerald-500/10 text-sm h-11"
                  onClick={() => {
                    const r = mockDatabaseService.generateRandomReport();
                    toast.success(`Generated: ${r.title} (${r.type})`);
                  }}
                >
                  <Plus size={15} />
                  Generate Random Report
                </button>
                <button
                  id="mock-clear-btn"
                  className="btn-danger hover:shadow-none bg-[#FF0055]/15 hover:bg-[#FF0055]/30 text-[#FF0055] border border-[#FF0055]/30 text-sm h-11"
                  onClick={() => {
                    mockDatabaseService.clear();
                    toast.success('Cleared all database data');
                  }}
                >
                  <Trash2 size={15} />
                  Clear Database
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Users Tab ──────────────────────────────────────────────────── */}
      {tab === 'users' && (
        <div className="space-y-3">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
          ) : users.map((u) => (
            <div key={u.uid} className="cyber-card p-4 flex items-center gap-3">
              <img
                src={u.profilePicUrl || getAvatarUrl(u.name, u.uid)}
                alt={u.name}
                className="w-10 h-10 rounded-xl border border-slate-700 flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-white font-semibold text-sm">{u.name}</p>
                  {u.role === 'admin' && (
                    <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded font-bold">ADMIN</span>
                  )}
                  {u.status === 'blocked' && (
                    <span className="text-[10px] bg-[#FF0055]/20 text-[#FF0055] px-1.5 py-0.5 rounded font-bold">BLOCKED</span>
                  )}
                </div>
                <p className="text-slate-500 text-xs truncate">{u.email}</p>
              </div>
              <button
                className={cn(
                  'btn-ghost text-xs px-3 py-1.5',
                  u.status === 'blocked' ? 'text-emerald-400' : 'text-[#FF0055]'
                )}
                onClick={() => setBlockTarget(u)}
                disabled={u.role === 'admin'}
                aria-label={u.status === 'blocked' ? 'Unblock user' : 'Block user'}
              >
                {u.status === 'blocked' ? <ShieldCheck size={14} /> : <ShieldBan size={14} />}
                {u.status === 'blocked' ? 'Unblock' : 'Block'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ─── Reports Tab ────────────────────────────────────────────────── */}
      {tab === 'reports' && (
        <div className="space-y-3">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} lines={2} />)
          ) : reports.map((r) => (
            <div key={r.reportId} className="cyber-card p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={r.type === 'lost' ? 'badge-lost' : 'badge-found'}>
                      {r.type}
                    </span>
                    <span className="text-xs text-slate-400">{CATEGORY_EMOJI[r.category]} {r.category}</span>
                    <span className={cn(STATUS_CLASS[r.status], 'text-[10px]')}>{r.status}</span>
                  </div>
                  <p className="text-white font-semibold text-sm truncate">{r.title}</p>
                  <p className="text-slate-500 text-xs mt-0.5">{timeAgo(r.timestamp)}</p>
                </div>
              </div>
              <div className="flex gap-2 mt-2">
                <button
                  className="btn-ghost text-xs px-3 py-1.5 gap-1"
                  onClick={() => navigate(`/report/${r.reportId}`)}
                >
                  <Eye size={12} />
                  View
                </button>
                {r.status !== 'Archived' && (
                  <button
                    className="btn-ghost text-xs px-3 py-1.5 gap-1 text-amber-400"
                    onClick={() => handleArchiveReport(r)}
                  >
                    Archive
                  </button>
                )}
                <button
                  className="btn-ghost text-xs px-3 py-1.5 gap-1 text-[#FF0055]"
                  onClick={() => setDeleteTarget(r)}
                >
                  <Trash2 size={12} />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Block user modal */}
      <ConfirmModal
        isOpen={!!blockTarget}
        onClose={() => setBlockTarget(null)}
        onConfirm={handleToggleBlock}
        title={blockTarget?.status === 'blocked' ? 'Unblock User' : 'Block User'}
        message={
          blockTarget?.status === 'blocked'
            ? `Unblock ${blockTarget?.name}? They will regain full access.`
            : `Block ${blockTarget?.name}? They will lose access to the platform.`
        }
        confirmLabel={blockTarget?.status === 'blocked' ? 'Unblock' : 'Block'}
        isDangerous={blockTarget?.status !== 'blocked'}
        loading={processing}
      />

      {/* Delete report modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteReport}
        title="Delete Report"
        message={`Delete "${deleteTarget?.title}"? This cannot be undone.`}
        confirmLabel="Delete"
        isDangerous
        loading={processing}
      />
    </div>
  );
}
