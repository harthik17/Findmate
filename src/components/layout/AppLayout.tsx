// ─── Layout Shell ──────────────────────────────────────────────────────────
// Cyberpunk-themed app shell with:
//   - Desktop: sidebar navigation + main content area
//   - Mobile: top nav + bottom navigation bar
// Includes scan-line ambient effect and notification badge.

import React, { useState, ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  MessageSquare,
  User,
  Shield,
  LogOut,
  Menu,
  X,
  Bell,
  Search,
  Radar,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { cn, getAvatarUrl } from '../../utils/helpers';
import toast from 'react-hot-toast';

export function FindMateLogo({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 2v20M2 12h20" strokeDasharray="3 3" />
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
  );
}

// ─── Nav Item Definition ──────────────────────────────────────────────────────

interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  badge?: number;
  adminOnly?: boolean;
}

function buildNavItems(totalUnread: number, isAdmin: boolean): NavItem[] {
  const items: NavItem[] = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/report/new', icon: PlusCircle, label: 'Report' },
    { to: '/chats', icon: MessageSquare, label: 'Chats', badge: totalUnread },
    { to: '/profile', icon: User, label: 'Profile' },
  ];
  if (isAdmin) {
    items.push({ to: '/admin', icon: Shield, label: 'Admin', adminOnly: true });
  }
  return items;
}

// ─── Main Layout ─────────────────────────────────────────────────────────────

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { user, userProfile, isAdmin, logOut } = useAuth();
  const { totalUnread } = useChat();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const navItems = buildNavItems(totalUnread, isAdmin);

  const handleLogOut = async () => {
    setSigningOut(true);
    try {
      await logOut();
      navigate('/login');
      toast.success('Signed out successfully');
    } catch {
      toast.error('Sign out failed');
    } finally {
      setSigningOut(false);
    }
  };

  const avatarUrl = userProfile?.profilePicUrl || getAvatarUrl(userProfile?.name || 'U', user?.uid);

  return (
    <div className="min-h-screen bg-black flex">
      {/* Ambient scan-line effect */}
      <div className="scan-line" aria-hidden="true" />

      {/* ── Desktop Sidebar ──────────────────────────────────────────────── */}
      <aside className="hidden lg:flex w-64 flex-col fixed inset-y-0 left-0 z-40">
        <div className="flex flex-col h-full bg-[#09090b] border-r border-zinc-900">
          {/* Logo */}
          <div className="px-6 py-6 border-b border-zinc-900">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-white text-black flex items-center justify-center">
                <FindMateLogo className="w-5 h-5 text-black" />
              </div>
              <div>
                <h1 className="text-white font-black text-base tracking-tight leading-none">FindMate</h1>
                <p className="text-zinc-500 text-[9px] font-mono tracking-widest mt-0.5">AI MATCH ENGINE</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Sidebar navigation">
            {navItems.map((item) => (
              <SidebarNavItem key={item.to} item={item} active={location.pathname.startsWith(item.to)} />
            ))}
          </nav>

          {/* User profile + Sign out */}
          <div className="px-3 pb-6 pt-3 border-t border-zinc-900 space-y-2">
            <Link
              to="/profile"
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-zinc-900 transition-colors"
            >
              <img
                src={avatarUrl}
                alt={userProfile?.name || 'User'}
                className="w-9 h-9 rounded-lg object-cover border border-zinc-800"
              />
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-semibold truncate">{userProfile?.name || 'User'}</p>
                <p className="text-zinc-500 text-xs truncate">{user?.email}</p>
              </div>
              <ChevronRight size={14} className="text-zinc-700" />
            </Link>
            <button
              className="w-full btn-ghost text-sm justify-start gap-3"
              onClick={handleLogOut}
              disabled={signingOut}
              id="sidebar-logout-btn"
            >
              <LogOut size={16} />
              {signingOut ? 'Signing out...' : 'Sign Out'}
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content Area ─────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col lg:ml-64">
        {/* Top Nav (Mobile + Desktop header) */}
        <header className="top-nav px-4 py-3 flex items-center gap-3" role="banner">
          {/* Mobile hamburger */}
          <button
            className="lg:hidden btn-ghost p-2"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            id="mobile-menu-btn"
          >
            <Menu size={20} />
          </button>

          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center gap-2 flex-1">
            <FindMateLogo className="w-4 h-4 text-white" />
            <span className="text-white font-black text-base tracking-tight">FindMate</span>
          </div>

          {/* Desktop page title area */}
          <div className="hidden lg:block flex-1">
            <p className="text-slate-500 text-xs font-mono">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </p>
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (location.pathname === '/dashboard') {
                  document.getElementById('dashboard-search')?.focus();
                } else {
                  navigate('/dashboard?focusSearch=true');
                }
              }}
              className="btn-ghost p-2 rounded-xl"
              aria-label="Search reports"
            >
              <Search size={18} />
            </button>
            <div className="relative">
              <Link
                to="/chats"
                className="btn-ghost p-2 rounded-xl flex items-center justify-center"
                aria-label="Notifications"
              >
                <Bell size={18} />
              </Link>
              {totalUnread > 0 && (
                <span className="unread-badge" aria-label={`${totalUnread} unread messages`}>
                  {totalUnread > 9 ? '9+' : totalUnread}
                </span>
              )}
            </div>
            <Link to="/profile" className="ml-1">
              <img
                src={avatarUrl}
                alt="Profile"
                className="w-8 h-8 rounded-lg object-cover border border-zinc-800 hover:border-white transition-colors"
              />
            </Link>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 pb-20 lg:pb-6 overflow-auto view-transition-enter" role="main">
          {children}
        </main>
      </div>

      {/* ── Mobile Bottom Nav ──────────────────────────────────────────────── */}
      <nav className="bottom-nav lg:hidden safe-bottom" aria-label="Bottom navigation">
        <div className="flex items-center justify-around py-2 px-2">
          {navItems.slice(0, 5).map((item) => (
            <BottomNavItem
              key={item.to}
              item={item}
              active={location.pathname.startsWith(item.to)}
            />
          ))}
        </div>
      </nav>

      {/* ── Mobile Slide-out Drawer ─────────────────────────────────────────── */}
      {drawerOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/60 z-50 lg:hidden animate-fade-in"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed left-0 inset-y-0 w-72 z-50 bg-[#09090b] border-r border-zinc-900 flex flex-col animate-slide-up lg:hidden">
            {/* Drawer header */}
            <div className="px-6 py-5 border-b border-zinc-900 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FindMateLogo className="w-5 h-5 text-white" />
                <span className="text-white font-black text-lg tracking-tight">FindMate</span>
              </div>
              <button
                className="btn-ghost p-2"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>

            {/* User card */}
            <div className="px-4 py-4 border-b border-zinc-900">
              <div className="flex items-center gap-3">
                <img src={avatarUrl} alt="User avatar" className="w-10 h-10 rounded-lg border border-zinc-800" />
                <div className="min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{userProfile?.name}</p>
                  <p className="text-zinc-400 text-xs">{isAdmin ? 'Administrator' : 'Member'}</p>
                </div>
              </div>
            </div>

            {/* Nav items */}
            <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <SidebarNavItem
                  key={item.to}
                  item={item}
                  active={location.pathname.startsWith(item.to)}
                  onClick={() => setDrawerOpen(false)}
                />
              ))}
            </nav>

            {/* Sign out */}
            <div className="px-3 pb-6 pt-3 border-t border-zinc-900">
              <button
                className="w-full btn-ghost justify-start gap-3 text-sm"
                onClick={() => { setDrawerOpen(false); handleLogOut(); }}
                disabled={signingOut}
              >
                <LogOut size={16} />
                Sign Out
              </button>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}

// ─── Sidebar Nav Item ─────────────────────────────────────────────────────────

function SidebarNavItem({
  item,
  active,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  onClick?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 relative',
        active
          ? 'bg-zinc-900 text-white border border-zinc-850'
          : 'text-zinc-400 hover:text-white hover:bg-zinc-900/50'
      )}
      aria-current={active ? 'page' : undefined}
    >
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-white rounded-r-full" />
      )}
      <Icon size={18} strokeWidth={active ? 2.5 : 2} />
      <span>{item.label}</span>
      {(item.badge ?? 0) > 0 && (
        <span className="ml-auto min-w-[20px] h-5 rounded-full bg-white text-black text-[10px] font-bold flex items-center justify-center px-1">
          {item.badge! > 9 ? '9+' : item.badge}
        </span>
      )}
      {item.adminOnly && (
        <span className="ml-auto text-[10px] bg-zinc-850 text-zinc-300 px-1.5 py-0.5 rounded font-mono">
          ADMIN
        </span>
      )}
    </Link>
  );
}

// ─── Bottom Nav Item ──────────────────────────────────────────────────────────

function BottomNavItem({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      className={cn(
        'flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg transition-all duration-200 relative min-w-[56px]',
        active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
      )}
      aria-current={active ? 'page' : undefined}
      aria-label={item.label}
    >
      <div className="relative">
        <Icon size={22} strokeWidth={active ? 2.5 : 2} />
        {(item.badge ?? 0) > 0 && (
          <span className="unread-badge" aria-label={`${item.badge} notifications`}>
            {item.badge! > 9 ? '9+' : item.badge}
          </span>
        )}
      </div>
      <span className={cn('text-[10px] font-medium', active ? 'text-white' : 'text-zinc-650')}>
        {item.label}
      </span>
      {active && (
        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white" />
      )}
    </Link>
  );
}
