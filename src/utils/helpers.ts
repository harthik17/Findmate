// ─── General Utility Functions ────────────────────────────────────────────
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatDistanceToNow, format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/** Merge Tailwind classes intelligently */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Convert Firestore Timestamp to JS Date */
export function toDate(ts: Timestamp | null | undefined): Date {
  if (!ts) return new Date();
  return ts.toDate();
}

/** Relative time string: "3 minutes ago" */
export function timeAgo(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Unknown';
  return formatDistanceToNow(ts.toDate(), { addSuffix: true });
}

/** Formatted date string: "Jun 16, 2026" */
export function formatDate(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Unknown';
  return format(ts.toDate(), 'MMM dd, yyyy');
}

/** Full datetime: "Jun 16, 2026 at 5:30 PM" */
export function formatDateTime(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Unknown';
  return format(ts.toDate(), "MMM dd, yyyy 'at' h:mm a");
}

/** Truncate long text */
export function truncate(text: string, maxLength = 80): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
}

/** Category emoji map for visual flair */
export const CATEGORY_EMOJI: Record<string, string> = {
  Electronics: '📱',
  Wallet: '👛',
  Keys: '🔑',
  Documents: '📄',
  Pets: '🐾',
  Jewelry: '💎',
  Bags: '👜',
  Others: '📦',
};

/** Category color for badges */
export const CATEGORY_COLOR: Record<string, string> = {
  Electronics: 'text-blue-400 bg-blue-500/10 border-blue-500/30',
  Wallet: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
  Keys: 'text-orange-400 bg-orange-500/10 border-orange-500/30',
  Documents: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
  Pets: 'text-green-400 bg-green-500/10 border-green-500/30',
  Jewelry: 'text-pink-400 bg-pink-500/10 border-pink-500/30',
  Bags: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
  Others: 'text-slate-400 bg-slate-500/10 border-slate-500/30',
};

/** Generate a deterministic avatar URL from name initials */
export function getAvatarUrl(name: string, uid?: string): string {
  const initials = name
    .split(' ')
    .map((n) => n[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 2);

  const colors = ['00E6FF', 'FF0055', '7C3AED', '10B981', 'F59E0B', 'EF4444'];
  const colorIndex = uid
    ? uid.charCodeAt(0) % colors.length
    : Math.floor(Math.random() * colors.length);
  const bg = colors[colorIndex];

  return `https://ui-avatars.com/api/?name=${encodeURIComponent(initials)}&background=${bg}&color=0A0E17&bold=true&size=128`;
}

/** Generate confidence bar color based on score */
export function getConfidenceColor(score: number): string {
  if (score >= 85) return '#00E6FF';
  if (score >= 75) return '#10B981';
  if (score >= 60) return '#F59E0B';
  return '#FF0055';
}

/** Request browser/native notification permission */
export async function requestNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      return status.display === 'granted';
    } catch (err) {
      console.error('Capacitor local notifications permission error:', err);
      return false;
    }
  }

  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  try {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  } catch {
    return false;
  }
}

/** Show a browser or native system tray notification */
export async function showBrowserNotification(title: string, body: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') {
        // Create the notification channel for Android 8+
        await LocalNotifications.createChannel({
          id: 'chat_messages',
          name: 'Chat Messages',
          description: 'New chat messages alerts',
          importance: 5, // High importance (heads-up notification)
          visibility: 1, // Public
          vibration: true,
        });

        await LocalNotifications.schedule({
          notifications: [
            {
              title,
              body,
              id: Math.floor(Math.random() * 1000000),
              schedule: { at: new Date(Date.now() + 50) },
              channelId: 'chat_messages',
            }
          ]
        });
      }
    } catch (err) {
      console.error('Capacitor schedule notification error:', err);
    }
    return;
  }

  if (Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    });
  }
}

/** All available report categories */
export const REPORT_CATEGORIES = [
  'Electronics',
  'Wallet',
  'Keys',
  'Documents',
  'Pets',
  'Jewelry',
  'Bags',
  'Others',
] as const;

/** Status badge class map */
export const STATUS_CLASS: Record<string, string> = {
  Lost: 'badge-lost',
  Found: 'badge-found',
  Resolved: 'badge-resolved',
  Pending: 'badge-pending',
  Archived: 'text-slate-500 bg-slate-800 border border-slate-700 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold',
};
