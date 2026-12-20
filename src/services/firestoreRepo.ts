// ─── Firestore Repository Layer ────────────────────────────────────────────
// Implements cache-first reads to minimize daily Firestore document reads.
// Strategy: getDocsFromCache() → fallback to getDocsFromServer() with limit(20).
// In mock mode, falls back transparently to localStorage.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  getDocFromCache,
  getDocsFromCache,
  getDocFromServer,
  getDocsFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  DocumentData,
  DocumentSnapshot,
  QuerySnapshot,
  QueryDocumentSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db, isMockMode } from './firebase';
import type { Report, UserProfile, Chat, Message, Match } from '../types';
import { localTextEmbedding } from './geminiService';

const MAX_DOCS = 20; // Firestore free tier read budget per query

// ─────────────────────────────────────────────────────────────────────────────
// MOCK MODE BACKEND FALLBACK SYSTEM
// ─────────────────────────────────────────────────────────────────────────────

interface MockListener {
  id: string;
  callback: (data: any) => void;
}
const mockListeners: MockListener[] = [];

function registerMockListener(id: string, callback: (data: any) => void): () => void {
  const listener = { id, callback };
  mockListeners.push(listener);
  return () => {
    const idx = mockListeners.indexOf(listener);
    if (idx !== -1) mockListeners.splice(idx, 1);
  };
}

function triggerMockListener(id: string, data: any) {
  mockListeners.forEach((l) => {
    if (l.id === id) {
      l.callback(data);
    }
  });
}

function triggerUserChatsChange(uid: string) {
  const chatsObj = JSON.parse(localStorage.getItem('findmate_mock_chats') || '{}');
  const userChatsList = Object.values(chatsObj)
    .map(convertMockChat)
    .filter((c) => c.participantIds.includes(uid))
    .sort((a, b) => b.lastMessageTime.seconds - a.lastMessageTime.seconds);
  triggerMockListener('userchats_' + uid, userChatsList);
}

function parseTimestamp(t: any): Timestamp {
  if (!t) return Timestamp.now();
  if (t instanceof Timestamp) return t;
  if (typeof t.seconds === 'number') {
    return new Timestamp(t.seconds, t.nanoseconds || 0);
  }
  return Timestamp.now();
}

function convertMockReport(r: any): Report {
  return {
    ...r,
    timestamp: parseTimestamp(r.timestamp),
  };
}

function convertMockUserProfile(u: any): UserProfile {
  return {
    ...u,
    createdAt: parseTimestamp(u.createdAt),
  };
}

function convertMockChat(c: any): Chat {
  return {
    ...c,
    lastMessageTime: parseTimestamp(c.lastMessageTime),
  };
}

function convertMockMessage(m: any): Message {
  return {
    ...m,
    timestamp: parseTimestamp(m.timestamp),
  };
}

export function seedMockDatabase() {
  const SEED_VERSION = 'v5'; // bump this to force clean reset after schema/storage changes
  const currentSeed = localStorage.getItem('findmate_mock_seeded');
  if (currentSeed === SEED_VERSION || currentSeed === 'cleared') return;

  // Wipe all legacy mock data (including stale blob: image URLs and demo accounts)
  localStorage.removeItem('findmate_mock_user');
  localStorage.setItem('findmate_mock_users', JSON.stringify({}));
  localStorage.setItem('findmate_mock_reports', JSON.stringify({}));
  localStorage.setItem('findmate_mock_chats', JSON.stringify({}));
  localStorage.setItem('findmate_mock_messages', JSON.stringify({}));
  localStorage.setItem('findmate_mock_matches', JSON.stringify({}));

  localStorage.setItem('findmate_mock_seeded', SEED_VERSION);
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function docToReport(doc: QueryDocumentSnapshot | DocumentSnapshot): Report | null {
  if (!doc.exists()) return null;
  return { reportId: doc.id, ...doc.data() } as Report;
}

function docToUser(doc: QueryDocumentSnapshot | DocumentSnapshot): UserProfile | null {
  if (!doc.exists()) return null;
  return { uid: doc.id, ...doc.data() } as UserProfile;
}

function docToChat(doc: QueryDocumentSnapshot | DocumentSnapshot): Chat | null {
  if (!doc.exists()) return null;
  return { chatId: doc.id, ...doc.data() } as Chat;
}

/**
 * Cache-first document fetch.
 * Reads from IndexedDB first; falls back to network on cache miss.
 */
async function getDocCacheFirst(ref: ReturnType<typeof doc>): Promise<DocumentSnapshot> {
  try {
    const cached = await getDocFromCache(ref);
    if (cached.exists()) return cached;
  } catch (_) { /* cache miss */ }
  return getDocFromServer(ref);
}

/**
 * Cache-first collection query.
 * Returns cached results immediately; falls back to server with limit(20).
 */
async function getDocsCacheFirst(q: ReturnType<typeof query>): Promise<QuerySnapshot<DocumentData>> {
  try {
    const cached = await getDocsFromCache(q);
    if (!cached.empty) return cached as QuerySnapshot<DocumentData>;
  } catch (_) { /* cache miss */ }
  return getDocsFromServer(q) as Promise<QuerySnapshot<DocumentData>>;
}

// ─────────────────────────────────────────────────────────────────────────────
// USERS
// ─────────────────────────────────────────────────────────────────────────────

export const usersRepo = {
  async get(uid: string): Promise<UserProfile | null> {
    if (isMockMode) {
      seedMockDatabase();
      const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      return users[uid] ? convertMockUserProfile(users[uid]) : null;
    }
    const ref = doc(db, 'users', uid);
    const snap = await getDocCacheFirst(ref);
    return docToUser(snap);
  },

  async create(uid: string, data: Omit<UserProfile, 'uid' | 'createdAt'>): Promise<void> {
    if (isMockMode) {
      seedMockDatabase();
      const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      const newUser = {
        uid,
        ...data,
        createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      };
      users[uid] = newUser;
      localStorage.setItem('findmate_mock_users', JSON.stringify(users));
      triggerMockListener('user_' + uid, convertMockUserProfile(newUser));
      return;
    }
    await setDoc(doc(db, 'users', uid), {
      uid,
      ...data,
      createdAt: serverTimestamp(),
    });
  },

  async update(uid: string, data: Partial<UserProfile>): Promise<void> {
    if (isMockMode) {
      seedMockDatabase();
      const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      if (users[uid]) {
        users[uid] = { ...users[uid], ...data };
        localStorage.setItem('findmate_mock_users', JSON.stringify(users));
        triggerMockListener('user_' + uid, convertMockUserProfile(users[uid]));
      }
      return;
    }
    await updateDoc(doc(db, 'users', uid), data);
  },

  async list(): Promise<UserProfile[]> {
    if (isMockMode) {
      seedMockDatabase();
      const usersObj = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      return Object.values(usersObj).map(convertMockUserProfile);
    }
    const q = query(collection(db, 'users'), limit(MAX_DOCS));
    const snap = await getDocsCacheFirst(q);
    return snap.docs.map((d) => docToUser(d)).filter(Boolean) as UserProfile[];
  },

  onSnapshot(uid: string, callback: (user: UserProfile | null) => void): Unsubscribe {
    if (isMockMode) {
      seedMockDatabase();
      const users = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
      const initial = users[uid] ? convertMockUserProfile(users[uid]) : null;
      callback(initial);
      return registerMockListener('user_' + uid, callback);
    }
    return onSnapshot(doc(db, 'users', uid), (snap) => callback(docToUser(snap)));
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// REPORTS
// ─────────────────────────────────────────────────────────────────────────────

export const reportsRepo = {
  async get(reportId: string): Promise<Report | null> {
    if (isMockMode) {
      seedMockDatabase();
      const reports = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      return reports[reportId] ? convertMockReport(reports[reportId]) : null;
    }
    const ref = doc(db, 'reports', reportId);
    const snap = await getDocCacheFirst(ref);
    return docToReport(snap);
  },

  async create(data: Omit<Report, 'reportId' | 'timestamp'>): Promise<string> {
    if (isMockMode) {
      seedMockDatabase();
      const reportId = 'report_' + Math.random().toString(36).substring(2, 11);
      const reports = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      const newReport = {
        reportId,
        ...data,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      };
      reports[reportId] = newReport;
      localStorage.setItem('findmate_mock_reports', JSON.stringify(reports));

      // Trigger changes
      const allReports = Object.values(reports).map(convertMockReport).sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
      triggerMockListener('reports', allReports);
      return reportId;
    }
    const ref = await addDoc(collection(db, 'reports'), {
      ...data,
      timestamp: serverTimestamp(),
    });
    return ref.id;
  },

  async update(reportId: string, data: Partial<Report>): Promise<void> {
    if (isMockMode) {
      seedMockDatabase();
      const reports = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      if (reports[reportId]) {
        reports[reportId] = { ...reports[reportId], ...data };
        localStorage.setItem('findmate_mock_reports', JSON.stringify(reports));
        const allReports = Object.values(reports).map(convertMockReport).sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
        triggerMockListener('reports', allReports);
      }
      return;
    }
    await updateDoc(doc(db, 'reports', reportId), data);
  },

  async delete(reportId: string): Promise<void> {
    if (isMockMode) {
      seedMockDatabase();
      const reports = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      if (reports[reportId]) {
        delete reports[reportId];
        localStorage.setItem('findmate_mock_reports', JSON.stringify(reports));
        const allReports = Object.values(reports).map(convertMockReport).sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
        triggerMockListener('reports', allReports);
      }
      return;
    }
    await deleteDoc(doc(db, 'reports', reportId));
  },

  async list(
    filters: {
      type?: 'lost' | 'found';
      reporterId?: string;
      status?: string;
      category?: string;
    } = {}
  ): Promise<Report[]> {
    if (isMockMode) {
      seedMockDatabase();
      const reportsObj = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      let reports = Object.values(reportsObj).map(convertMockReport);
      if (filters.type) {
        reports = reports.filter((r) => r.type === filters.type);
      }
      if (filters.reporterId) {
        reports = reports.filter((r) => r.reporterId === filters.reporterId);
      }
      return reports.sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
    }

    let q = query(
      collection(db, 'reports'),
      orderBy('timestamp', 'desc'),
      limit(MAX_DOCS)
    );

    if (filters.type) {
      q = query(
        collection(db, 'reports'),
        where('type', '==', filters.type),
        orderBy('timestamp', 'desc'),
        limit(MAX_DOCS)
      );
    } else if (filters.reporterId) {
      q = query(
        collection(db, 'reports'),
        where('reporterId', '==', filters.reporterId),
        orderBy('timestamp', 'desc'),
        limit(MAX_DOCS)
      );
    }

    const snap = await getDocsCacheFirst(q);
    return snap.docs.map((d) => docToReport(d)).filter(Boolean) as Report[];
  },

  onSnapshot(
    filters: { type?: 'lost' | 'found' } = {},
    callback: (reports: Report[]) => void
  ): Unsubscribe {
    if (isMockMode) {
      seedMockDatabase();
      const triggerFilteredCallback = (allReports: Report[]) => {
        let filtered = [...allReports];
        if (filters.type) {
          filtered = filtered.filter((r) => r.type === filters.type);
        }
        callback(filtered);
      };
      
      const reportsObj = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      const initialReports = Object.values(reportsObj).map(convertMockReport).sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
      triggerFilteredCallback(initialReports);

      return registerMockListener('reports', triggerFilteredCallback);
    }

    let q = query(
      collection(db, 'reports'),
      orderBy('timestamp', 'desc'),
      limit(MAX_DOCS)
    );

    if (filters.type) {
      q = query(
        collection(db, 'reports'),
        where('type', '==', filters.type),
        orderBy('timestamp', 'desc'),
        limit(MAX_DOCS)
      );
    }

    return onSnapshot(q, (snap) => {
      const reports = snap.docs.map((d) => docToReport(d)).filter(Boolean) as Report[];
      callback(reports);
    });
  },

  async listWithEmbeddings(oppositeType: 'lost' | 'found'): Promise<Report[]> {
    if (isMockMode) {
      seedMockDatabase();
      const reportsObj = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      return Object.values(reportsObj)
        .map(convertMockReport)
        .filter((r) => r.type === oppositeType && r.embedding && r.embedding.length > 0);
    }

    const q = query(
      collection(db, 'reports'),
      where('type', '==', oppositeType),
      orderBy('timestamp', 'desc'),
      limit(MAX_DOCS)
    );
    const snap = await getDocsCacheFirst(q);
    return (snap.docs.map((d) => docToReport(d)).filter(Boolean) as Report[]).filter(
      (r) => r.embedding && r.embedding.length > 0
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// CHATS
// ─────────────────────────────────────────────────────────────────────────────

export const chatsRepo = {
  async getOrCreate(uid1: string, uid2: string): Promise<string> {
    if (isMockMode) {
      seedMockDatabase();
      const chatId = [uid1, uid2].sort().join('_');
      const chats = JSON.parse(localStorage.getItem('findmate_mock_chats') || '{}');
      if (!chats[chatId]) {
        chats[chatId] = {
          chatId,
          participantIds: [uid1, uid2],
          lastMessage: '',
          lastMessageTime: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        };
        localStorage.setItem('findmate_mock_chats', JSON.stringify(chats));
        triggerUserChatsChange(uid1);
        triggerUserChatsChange(uid2);
      }
      return chatId;
    }

    const chatId = [uid1, uid2].sort().join('_');
    const ref = doc(db, 'chats', chatId);
    const snap = await getDocCacheFirst(ref);

    if (!snap.exists()) {
      await setDoc(ref, {
        chatId,
        participantIds: [uid1, uid2],
        lastMessage: '',
        lastMessageTime: serverTimestamp(),
      });
    }
    return chatId;
  },

  async get(chatId: string): Promise<Chat | null> {
    if (isMockMode) {
      seedMockDatabase();
      const chats = JSON.parse(localStorage.getItem('findmate_mock_chats') || '{}');
      return chats[chatId] ? convertMockChat(chats[chatId]) : null;
    }
    const ref = doc(db, 'chats', chatId);
    const snap = await getDocCacheFirst(ref);
    return docToChat(snap);
  },

  onUserChats(uid: string, callback: (chats: Chat[]) => void): Unsubscribe {
    if (isMockMode) {
      seedMockDatabase();
      const getChats = () => {
        const chatsObj = JSON.parse(localStorage.getItem('findmate_mock_chats') || '{}');
        return Object.values(chatsObj)
          .map(convertMockChat)
          .filter((c) => c.participantIds.includes(uid))
          .sort((a, b) => b.lastMessageTime.seconds - a.lastMessageTime.seconds);
      };
      callback(getChats());
      return registerMockListener('userchats_' + uid, callback);
    }

    const q = query(
      collection(db, 'chats'),
      where('participantIds', 'array-contains', uid),
      limit(MAX_DOCS)
    );

    return onSnapshot(q, (snap) => {
      const chats = snap.docs.map((d) => docToChat(d)).filter(Boolean) as Chat[];
      chats.sort((a, b) => {
        const timeA = a.lastMessageTime?.seconds || (Date.now() / 1000);
        const timeB = b.lastMessageTime?.seconds || (Date.now() / 1000);
        return timeB - timeA;
      });
      callback(chats);
    });
  },

  async sendMessage(chatId: string, senderId: string, text: string): Promise<void> {
    if (isMockMode) {
      seedMockDatabase();
      const messagesObj = JSON.parse(localStorage.getItem('findmate_mock_messages') || '{}');
      const chatMessages = messagesObj[chatId] || [];
      const newMsg = {
        messageId: 'msg_' + Math.random().toString(36).substring(2, 11),
        senderId,
        text,
        timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      };
      chatMessages.push(newMsg);
      messagesObj[chatId] = chatMessages;
      localStorage.setItem('findmate_mock_messages', JSON.stringify(messagesObj));

      const chats = JSON.parse(localStorage.getItem('findmate_mock_chats') || '{}');
      let otherUid = 'system';
      if (chats[chatId]) {
        chats[chatId].lastMessage = text;
        chats[chatId].lastMessageTime = newMsg.timestamp;
        chats[chatId].lastSenderId = senderId;
        localStorage.setItem('findmate_mock_chats', JSON.stringify(chats));
        otherUid = chats[chatId].participantIds.find((id: string) => id !== senderId) || 'system';
        chats[chatId].participantIds.forEach((uid: string) => {
          triggerUserChatsChange(uid);
        });
      }

      triggerMockListener('messages_' + chatId, chatMessages.map(convertMockMessage));

      // Simulate real-time reply from the other user in mock mode
      setTimeout(() => {
        const currentMessages = JSON.parse(localStorage.getItem('findmate_mock_messages') || '{}');
        const list = currentMessages[chatId] || [];
        
        let replyText = "Hi! Let me double check and get back to you.";
        const lower = text.toLowerCase();
        if (lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
          replyText = "Hello! Thanks for reaching out. Are you inquiring about the reported item?";
        } else if (lower.includes('found') || lower.includes('find')) {
          replyText = "Oh, that's amazing! Thank you so much for finding it! Where can we meet to pick it up?";
        } else if (lower.includes('lost') || lower.includes('where')) {
          replyText = "It was lost around the main entrance area. Let me know if you spot it!";
        } else if (lower.includes('thanks') || lower.includes('thank')) {
          replyText = "You're very welcome! Let me know if anything changes.";
        }

        const replyMsg = {
          messageId: 'msg_' + Math.random().toString(36).substring(2, 11),
          senderId: otherUid,
          text: replyText,
          timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        };
        list.push(replyMsg);
        currentMessages[chatId] = list;
        localStorage.setItem('findmate_mock_messages', JSON.stringify(currentMessages));

        const updatedChats = JSON.parse(localStorage.getItem('findmate_mock_chats') || '{}');
        if (updatedChats[chatId]) {
          updatedChats[chatId].lastMessage = replyText;
          updatedChats[chatId].lastMessageTime = replyMsg.timestamp;
          updatedChats[chatId].lastSenderId = otherUid;
          localStorage.setItem('findmate_mock_chats', JSON.stringify(updatedChats));
          updatedChats[chatId].participantIds.forEach((uid: string) => {
            triggerUserChatsChange(uid);
          });
        }
        triggerMockListener('messages_' + chatId, list.map(convertMockMessage));
      }, 1500);

      return;
    }

    const messagesRef = collection(db, 'chats', chatId, 'messages');
    await addDoc(messagesRef, {
      senderId,
      text,
      timestamp: serverTimestamp(),
    });

    await updateDoc(doc(db, 'chats', chatId), {
      lastMessage: text,
      lastMessageTime: serverTimestamp(),
      lastSenderId: senderId,
    });
  },

  onMessages(
    chatId: string,
    callback: (messages: Message[]) => void
  ): Unsubscribe {
    if (isMockMode) {
      seedMockDatabase();
      const getMessages = () => {
        const messagesObj = JSON.parse(localStorage.getItem('findmate_mock_messages') || '{}');
        const list = messagesObj[chatId] || [];
        return list.map(convertMockMessage);
      };
      callback(getMessages());
      return registerMockListener('messages_' + chatId, callback);
    }

    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      limit(50)
    );

    return onSnapshot(q, (snap) => {
      const messages = snap.docs.map((d) => ({
        messageId: d.id,
        ...d.data(),
      })) as Message[];
      messages.sort((a, b) => {
        const timeA = a.timestamp?.seconds || (Date.now() / 1000);
        const timeB = b.timestamp?.seconds || (Date.now() / 1000);
        return timeA - timeB;
      });
      callback(messages);
    });
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// MATCHES
// ─────────────────────────────────────────────────────────────────────────────

export const matchesRepo = {
  async create(data: Omit<Match, 'matchId' | 'createdAt'>): Promise<string> {
    if (isMockMode) {
      seedMockDatabase();
      const matchId = 'match_' + Math.random().toString(36).substring(2, 11);
      const matches = JSON.parse(localStorage.getItem('findmate_mock_matches') || '{}');
      matches[matchId] = {
        matchId,
        ...data,
        createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      };
      localStorage.setItem('findmate_mock_matches', JSON.stringify(matches));
      return matchId;
    }

    const ref = await addDoc(collection(db, 'matches'), {
      ...data,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  },

  async update(matchId: string, status: Match['status']): Promise<void> {
    if (isMockMode) {
      seedMockDatabase();
      const matches = JSON.parse(localStorage.getItem('findmate_mock_matches') || '{}');
      if (matches[matchId]) {
        matches[matchId].status = status;
        localStorage.setItem('findmate_mock_matches', JSON.stringify(matches));
      }
      return;
    }
    await updateDoc(doc(db, 'matches', matchId), { status });
  },

  async listForReport(reportId: string): Promise<Match[]> {
    if (isMockMode) {
      seedMockDatabase();
      const matchesObj = JSON.parse(localStorage.getItem('findmate_mock_matches') || '{}');
      const reportsObj = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
      
      const matchesList = Object.values(matchesObj)
        .map((m: any) => ({
          ...m,
          createdAt: parseTimestamp(m.createdAt),
          lostReport: reportsObj[m.lostReportId] ? convertMockReport(reportsObj[m.lostReportId]) : undefined,
          foundReport: reportsObj[m.foundReportId] ? convertMockReport(reportsObj[m.foundReportId]) : undefined,
        }))
        .filter((m: any) => m.lostReportId === reportId || m.foundReportId === reportId) as Match[];
      
      return matchesList.sort((a, b) => b.confidenceScore - a.confidenceScore);
    }

    const q = query(
      collection(db, 'matches'),
      where('lostReportId', '==', reportId),
      orderBy('confidenceScore', 'desc'),
      limit(10)
    );
    const snap = await getDocsCacheFirst(q);
    return snap.docs.map((d) => ({ matchId: d.id, ...d.data() }) as Match);
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// MOCK DATABASE ADMIN CONTROLS
// ─────────────────────────────────────────────────────────────────────────────

export const mockDatabaseService = {
  reset() {
    localStorage.removeItem('findmate_mock_seeded');
    localStorage.removeItem('findmate_mock_users');
    localStorage.removeItem('findmate_mock_reports');
    localStorage.removeItem('findmate_mock_chats');
    localStorage.removeItem('findmate_mock_messages');
    
    // Call seedMockDatabase to regenerate default data
    seedMockDatabase();
    
    // Trigger listeners
    const reportsObj = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
    const allReports = Object.values(reportsObj).map(convertMockReport).sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
    triggerMockListener('reports', allReports);
    
    const usersObj = JSON.parse(localStorage.getItem('findmate_mock_users') || '{}');
    Object.keys(usersObj).forEach((uid) => {
      triggerMockListener('user_' + uid, convertMockUserProfile(usersObj[uid]));
      triggerUserChatsChange(uid);
    });
  },
  
  clear() {
    localStorage.removeItem('findmate_mock_users');
    localStorage.removeItem('findmate_mock_reports');
    localStorage.removeItem('findmate_mock_chats');
    localStorage.removeItem('findmate_mock_messages');
    localStorage.setItem('findmate_mock_seeded', 'cleared'); // Prevent auto seeding after clear
    
    triggerMockListener('reports', []);
    
    // Clear all user profiles and user chat subscriptions in mock memory
    triggerMockListener('user_alice_smith', null);
    triggerMockListener('user_john_doe', null);
    triggerMockListener('user_admin_uid', null);
    
    triggerMockListener('userchats_alice_smith', []);
    triggerMockListener('userchats_john_doe', []);
    triggerMockListener('userchats_admin_uid', []);
  },
  
  generateRandomReport() {
    seedMockDatabase();
    
    const mockTitles = {
      lost: [
        'Lost Black Leather Jacket',
        'Lost Gold Ring',
        'Lost Keys with Pikachu Keychain',
        'Lost Brown Leather Bag',
        'Lost Black AirPods Pro',
        'Lost Siamese Cat',
        'Lost Driving License',
      ],
      found: [
        'Found Leather Jacket',
        'Found Golden Wedding Ring',
        'Found Set of Keys with Pikachu',
        'Found Backpack/Bag',
        'Found AirPods Pro in Case',
        'Found Lost Siamese Cat',
        'Found Driving License / ID Card',
      ],
    };

    const mockDescriptions = {
      lost: [
        'Lost my favorite black leather jacket. It has a zipper pocket on the left sleeve. Lost near the metro station exit.',
        'Lost a gold ring with engraving "A&J" inside. Extremely sentimental. Dropped it near the central park cafe.',
        'Lost a bunch of keys on a ring with a yellow Pikachu silicone keychain. Probably dropped near the food court.',
        'Lost a brown leather shoulder bag containing a notebook and pens. Left it on a park bench.',
        'Lost my right AirPods Pro and wireless charging case. The case has a sticker of a rocket ship on the front.',
        'My Siamese cat "Milo" escaped. He has bright blue eyes and a red collar with a bell. Please contact me!',
        'Lost my driving license card. Name starts with Chakradhar. Lost it around the office area corridor.',
      ],
      found: [
        'Found a premium black leather jacket hanging near the metro exit. Let me know if it belongs to you.',
        'Found a golden wedding band / ring near the cafe garden. Inside has some initials engraved.',
        'Found keys with a yellow Pikachu toy keychain on the floor by the food court seating. Turned them into security.',
        'Found a brown leather bag/briefcase on a bench in the park. Contact me to verify contents and retrieve.',
        'Found a set of AirPods Pro in their charging case. The case has a rocket decal sticker. Found it in the library.',
        'Found a friendly Siamese cat with blue eyes wandering around the neighborhood. Has a red collar.',
        'Found a driving license card on the pathway. Has details of a resident. Safe with me, message to claim.',
      ],
    };

    const categories = ['Others', 'Jewelry', 'Keys', 'Bags', 'Electronics', 'Pets', 'Documents'];
    const type: 'lost' | 'found' = Math.random() > 0.5 ? 'lost' : 'found';
    const randomIndex = Math.floor(Math.random() * mockTitles[type].length);
    const title = mockTitles[type][randomIndex];
    const description = mockDescriptions[type][randomIndex];
    const category = categories[randomIndex] as any;

    const reportId = 'report_' + Math.random().toString(36).substring(2, 11);
    
    // Coordinates around Hyderabad center
    const lat = 17.44 + (Math.random() - 0.5) * 0.04;
    const lng = 78.37 + (Math.random() - 0.5) * 0.04;
    
    // Embedding alignment:
    const embedding = new Array(768).fill(0);
    // Setting specific indices to match their counter-parts
    embedding[10 + randomIndex] = 0.95;

    const newReport = {
      reportId,
      reporterId: type === 'lost' ? 'alice_smith' : 'john_doe',
      reporterName: type === 'lost' ? 'Alice Smith' : 'John Doe',
      reporterPhoto: type === 'lost' 
        ? 'https://ui-avatars.com/api/?name=Alice+Smith&background=FF0055&color=ffffff&bold=true&size=128'
        : 'https://ui-avatars.com/api/?name=John+Doe&background=00E6FF&color=0A0E17&bold=true&size=128',
      type,
      category,
      title,
      description,
      dateString: new Date(Date.now() - Math.random() * 86400000 * 5).toISOString().split('T')[0],
      timestamp: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
      location: {
        lat,
        lng,
        addressName: `Location near ${title.split(' ').slice(-2).join(' ')}, Hyderabad`,
      },
      imageUrls: [],
      status: type === 'lost' ? 'Lost' : 'Found',
      embedding,
    };

    const reportsObj = JSON.parse(localStorage.getItem('findmate_mock_reports') || '{}');
    reportsObj[reportId] = newReport;
    localStorage.setItem('findmate_mock_reports', JSON.stringify(reportsObj));

    // Trigger reports update
    const allReports = Object.values(reportsObj).map(convertMockReport).sort((a, b) => b.timestamp.seconds - a.timestamp.seconds);
    triggerMockListener('reports', allReports);

    return convertMockReport(newReport);
  }
};

