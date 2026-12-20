// ─── Shared TypeScript Types & Interfaces ─────────────────────────────────
// All domain models used across FindMate are defined here.

import { Timestamp } from 'firebase/firestore';

/** Firestore: /users/{uid} */
export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  profilePicUrl: string;
  createdAt: Timestamp;
  status: 'active' | 'blocked';
}

/** Geographic coordinate pair */
export interface GeoPoint {
  lat: number;
  lng: number;
  addressName: string;
}

/** Report categories */
export type ReportCategory =
  | 'Electronics'
  | 'Wallet'
  | 'Keys'
  | 'Documents'
  | 'Pets'
  | 'Jewelry'
  | 'Bags'
  | 'Others';

/** Report status */
export type ReportStatus = 'Lost' | 'Found' | 'Pending' | 'Resolved' | 'Archived';

/** Firestore: /reports/{reportId} */
export interface Report {
  reportId: string;
  reporterId: string;
  reporterName?: string;
  reporterPhoto?: string;
  type: 'lost' | 'found';
  category: ReportCategory;
  title: string;
  description: string;
  dateString: string;
  timestamp: Timestamp;
  location: GeoPoint;
  imageUrls: string[];
  status: ReportStatus;
  embedding: number[];
}

/** Firestore: /matches/{matchId} */
export interface Match {
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  confidenceScore: number;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: Timestamp;
  lostReport?: Report;
  foundReport?: Report;
}

/** Firestore: /chats/{chatId} */
export interface Chat {
  chatId: string;
  participantIds: string[];
  lastMessage: string;
  lastMessageTime: Timestamp;
  lastSenderId?: string;
  otherUser?: UserProfile;
  unreadCount?: number;
}

/** Firestore: /chats/{chatId}/messages/{messageId} */
export interface Message {
  messageId?: string;
  senderId: string;
  text: string;
  timestamp: Timestamp;
}

/** Computed match result (client-side) */
export interface AIMatchResult {
  report: Report;
  confidenceScore: number;
  isHighConfidence: boolean;
}

/** Report form state */
export interface ReportFormData {
  type: 'lost' | 'found';
  category: ReportCategory;
  title: string;
  description: string;
  dateString: string;
  location: GeoPoint | null;
  images: File[];
}

/** Notification data */
export interface AppNotification {
  id: string;
  type: 'match' | 'message' | 'status';
  title: string;
  body: string;
  timestamp: Date;
  read: boolean;
  link?: string;
}
