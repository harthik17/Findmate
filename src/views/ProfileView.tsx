// ─── User Profile View ────────────────────────────────────────────────────
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Edit2, LogOut, Shield, Package, Bell, BellOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usersRepo } from '../services/firestoreRepo';
import { useReports } from '../hooks/useReports';
import { ReportCard } from '../components/common/ReportCard';
import { SkeletonCard } from '../components/common/LoadingStates';
import { requestNotificationPermission } from '../utils/helpers';
import { cn, timeAgo, getAvatarUrl } from '../utils/helpers';
import toast from 'react-hot-toast';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/** Safely check Notification.permission — returns false in Android WebView */
function getNotifPermission(): boolean {
  try {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

export default function ProfileView() {
  const { user, userProfile, isAdmin, logOut, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { reports, loading } = useReports({ reporterId: user?.uid });

  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(userProfile?.name || '');
  const [savingName, setSavingName] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(false);

  useEffect(() => {
    async function checkPermission() {
      if (Capacitor.isNativePlatform()) {
        try {
          const status = await LocalNotifications.checkPermissions();
          setNotifEnabled(status.display === 'granted');
        } catch {
          setNotifEnabled(false);
        }
      } else {
        setNotifEnabled(getNotifPermission());
      }
    }
    checkPermission();
  }, []);

  const stats = {
    total: reports.length,
    lost: reports.filter((r) => r.type === 'lost').length,
    found: reports.filter((r) => r.type === 'found').length,
    resolved: reports.filter((r) => r.status === 'Resolved').length,
  };

  const handleSaveName = async () => {
    if (!user || !newName.trim()) return;
    setSavingName(true);
    try {
      await usersRepo.update(user.uid, { name: newName.trim() });
      await refreshProfile();
      setEditingName(false);
      toast.success('Name updated!');
    } catch {
      toast.error('Failed to update name');
    } finally {
      setSavingName(false);
    }
  };

  const handleNotifications = async () => {
    try {
      const granted = await requestNotificationPermission();
      setNotifEnabled(granted);
      toast(granted ? 'Notifications enabled!' : 'Notifications blocked. Tap the settings/lock icon in your browser address bar to allow.', {
        icon: granted ? '🔔' : '🔕',
      });
    } catch {
      toast.error('Notifications are not supported on this device');
    }
  };

  const handleLogOut = async () => {
    await logOut();
    navigate('/login');
    toast.success('Signed out');
  };

  return (
    <div className="max-w-2xl mx-auto p-4 lg:p-6 space-y-5 animate-fade-in">
      {/* Profile card */}
      <div className="cyber-card p-6">
        <div className="flex items-start gap-4">
          <div className="relative">
            <img
              src={userProfile?.profilePicUrl || getAvatarUrl(userProfile?.name || user?.email || 'U', user?.uid)}
              alt={userProfile?.name || 'Profile'}
              className="w-20 h-20 rounded-2xl border-2 border-slate-700 object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = getAvatarUrl(userProfile?.name || 'U', user?.uid);
              }}
            />
            {isAdmin && (
              <div className="absolute -top-1 -right-1 w-6 h-6 bg-amber-500 rounded-full flex items-center justify-center">
                <Shield size={12} className="text-white" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            {editingName ? (
              <div className="flex gap-2 mb-1">
                <input
                  id="profile-name-input"
                  type="text"
                  className="cyber-input text-sm h-9 flex-1"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  autoFocus
                />
                <button
                  className="btn-primary px-3 py-1.5 text-xs"
                  onClick={handleSaveName}
                  disabled={savingName}
                >
                  {savingName ? '...' : 'Save'}
                </button>
                <button
                  className="btn-ghost px-2 text-xs"
                  onClick={() => { setEditingName(false); setNewName(userProfile?.name || ''); }}
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-white font-bold text-xl truncate">{userProfile?.name}</h1>
                <button
                  id="profile-edit-name-btn"
                  className="btn-ghost p-1"
                  onClick={() => setEditingName(true)}
                  aria-label="Edit name"
                >
                  <Edit2 size={13} />
                </button>
              </div>
            )}
            <p className="text-slate-500 text-sm truncate">{user?.email}</p>
            <div className="flex items-center gap-2 mt-2">
              <span className={cn(
                'text-xs px-2 py-0.5 rounded-full font-semibold',
                isAdmin
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  : 'bg-[#00E6FF]/10 text-[#00E6FF] border border-[#00E6FF]/20'
              )}>
                {isAdmin ? '★ Admin' : '● Member'}
              </span>
              <span className="text-slate-600 text-xs">
                Joined {userProfile?.createdAt ? timeAgo(userProfile.createdAt) : 'recently'}
              </span>
            </div>
          </div>
        </div>

        {/* Stats row */}
        <div className="neon-divider" />
        <div className="grid grid-cols-4 gap-3 text-center">
          {[
            { label: 'Reports', value: stats.total, icon: Package },
            { label: 'Lost', value: stats.lost, color: 'text-[#FF0055]' },
            { label: 'Found', value: stats.found, color: 'text-[#00E6FF]' },
            { label: 'Resolved', value: stats.resolved, color: 'text-emerald-400' },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label}>
              <p className={cn('text-xl font-black', color || 'text-white')}>{value}</p>
              <p className="text-slate-600 text-xs">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Settings */}
      <div className="cyber-card overflow-hidden">
        <p className="cyber-label px-4 pt-4 pb-2">Settings</p>

        <button
          id="profile-notif-btn"
          className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-slate-800/30 transition-colors text-left"
          onClick={handleNotifications}
        >
          {notifEnabled ? (
            <Bell size={18} className="text-[#00E6FF]" />
          ) : (
            <BellOff size={18} className="text-slate-500" />
          )}
          <div className="flex-1">
            <p className="text-white text-sm font-medium">Push Notifications</p>
            <p className="text-slate-500 text-xs">{notifEnabled ? 'Enabled' : 'Tap to enable'}</p>
          </div>
          <div className={cn(
            'w-10 h-5 rounded-full transition-colors',
            notifEnabled ? 'bg-[#00E6FF]' : 'bg-slate-700'
          )}>
            <div className={cn(
              'w-4 h-4 rounded-full bg-white m-0.5 transition-transform',
              notifEnabled ? 'translate-x-5' : 'translate-x-0'
            )} />
          </div>
        </button>

        {isAdmin && (
          <>
            <div className="neon-divider mx-4 my-0" />
            <button
              id="profile-admin-panel-btn"
              className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-amber-500/5 transition-colors"
              onClick={() => navigate('/admin')}
            >
              <Shield size={18} className="text-amber-400" />
              <div className="flex-1 text-left">
                <p className="text-white text-sm font-medium">Admin Panel</p>
                <p className="text-slate-500 text-xs">Manage users and reports</p>
              </div>
            </button>
          </>
        )}

        <div className="neon-divider mx-4 my-0" />

        <button
          id="profile-logout-btn"
          className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-[#FF0055]/5 transition-colors text-[#FF0055]"
          onClick={handleLogOut}
        >
          <LogOut size={18} />
          <span className="text-sm font-medium">Sign Out</span>
        </button>
      </div>

      {/* User's reports */}
      <div>
        <p className="text-white font-bold mb-3">My Reports</p>
        {loading ? (
          <div className="space-y-3">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : reports.length === 0 ? (
          <div className="cyber-card p-6 text-center">
            <Package size={28} className="text-slate-600 mx-auto mb-2" />
            <p className="text-slate-500 text-sm">No reports yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <ReportCard
                key={report.reportId}
                report={report}
                onView={(r) => navigate(`/report/${r.reportId}`)}
                compact
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
