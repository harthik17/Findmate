// ─── Active Chat Context ───────────────────────────────────────────────────
// Tracks the currently active chat, unread counts, and notification state.
// Uses onSnapshot() for real-time badge updates and browser notifications.

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import { chatsRepo } from '../services/firestoreRepo';
import { showBrowserNotification } from '../utils/helpers';
import type { Chat } from '../types';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

interface ChatContextValue {
  chats: Chat[];
  activeChatId: string | null;
  totalUnread: number;
  unreadCounts: Record<string, number>;
  setActiveChatId: (id: string | null) => void;
  openChatWithUser: (otherUid: string) => Promise<string>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const prevLastMessages = useRef<Record<string, string>>({});

  // Subscribe to user's chats
  useEffect(() => {
    if (!user) {
      setChats([]);
      return;
    }

    const unsub = chatsRepo.onUserChats(user.uid, (updatedChats) => {
      // Detect new messages for browser/native notifications
      updatedChats.forEach((chat) => {
        const prev = prevLastMessages.current[chat.chatId];
        const isIncoming = chat.lastSenderId !== user.uid;
        const isNotActiveChat = chat.chatId !== activeChatId;
        const isBackground = document.hidden;

        if (
          prev !== undefined &&
          prev !== chat.lastMessage &&
          chat.lastMessage &&
          isIncoming
        ) {
          // Trigger system tray notification if app is in background, or user is in another tab/view
          if (isNotActiveChat || isBackground) {
            showBrowserNotification('📩 New Message', chat.lastMessage);
          }
          
          // Trigger in-app toast if user is not currently in this chat room
          if (isNotActiveChat) {
            toast(chat.lastMessage, {
              icon: '📩',
              duration: 4000,
              style: {
                background: '#09090b',
                color: '#ffffff',
                border: '1px solid #27272a',
              },
            });

            setUnreadCounts((prev) => ({
              ...prev,
              [chat.chatId]: (prev[chat.chatId] || 0) + 1,
            }));
          }
        }
        prevLastMessages.current[chat.chatId] = chat.lastMessage;
      });

      setChats(updatedChats);
    });

    return unsub;
  }, [user, activeChatId]);

  // Clear unread count when a chat is opened
  const handleSetActiveChatId = useCallback((id: string | null) => {
    setActiveChatId(id);
    if (id) {
      setUnreadCounts((prev) => ({ ...prev, [id]: 0 }));
    }
  }, []);

  const openChatWithUser = useCallback(
    async (otherUid: string): Promise<string> => {
      if (!user) throw new Error('Not authenticated');
      const chatId = await chatsRepo.getOrCreate(user.uid, otherUid);
      handleSetActiveChatId(chatId);
      return chatId;
    },
    [user, handleSetActiveChatId]
  );

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  return (
    <ChatContext.Provider
      value={{
        chats,
        activeChatId,
        totalUnread,
        unreadCounts,
        setActiveChatId: handleSetActiveChatId,
        openChatWithUser,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within <ChatProvider>');
  return ctx;
}
