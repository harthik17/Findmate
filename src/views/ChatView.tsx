// ─── Chat List & Chat Room Views ─────────────────────────────────────────
// ChatListView: Shows all active conversations with unread badge counts.
// ChatRoomView: Real-time messaging using Firestore onSnapshot().

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ChevronLeft, Send, MessageSquare, Search, Circle,
} from 'lucide-react';
import { chatsRepo, usersRepo } from '../services/firestoreRepo';
import { SkeletonRow } from '../components/common/LoadingStates';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import type { Chat, Message, UserProfile } from '../types';
import { cn, timeAgo, getAvatarUrl, formatDateTime } from '../utils/helpers';
import toast from 'react-hot-toast';

// ─────────────────────────────────────────────────────────────────────────────
// CHAT LIST VIEW
// ─────────────────────────────────────────────────────────────────────────────

export function ChatListView() {
  const { user } = useAuth();
  const { chats, setActiveChatId, unreadCounts } = useChat();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [chatUsers, setChatUsers] = useState<Record<string, UserProfile>>({});
  const [search, setSearch] = useState('');

  // Fetch other-user profiles for each chat
  useEffect(() => {
    if (!user || chats.length === 0) { setLoading(false); return; }

    const otherUids = chats.flatMap((c) => c.participantIds.filter((id) => id !== user.uid));
    const uniqueUids = [...new Set(otherUids)];

    Promise.all(uniqueUids.map((uid) => usersRepo.get(uid))).then((profiles) => {
      const map: Record<string, UserProfile> = {};
      profiles.forEach((p) => { if (p) map[p.uid] = p; });
      setChatUsers(map);
      setLoading(false);
    });
  }, [chats, user]);

  const filteredChats = chats.filter((chat) => {
    if (!search) return true;
    const otherUid = chat.participantIds.find((id) => id !== user?.uid);
    const otherUser = otherUid ? chatUsers[otherUid] : null;
    return otherUser?.name.toLowerCase().includes(search.toLowerCase()) ||
      chat.lastMessage.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="flex flex-col h-full max-w-2xl mx-auto">
      {/* Header */}
      <div className="px-4 pt-4 pb-3">
        <h1 className="text-white font-black text-2xl mb-3">Messages</h1>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            id="chat-search"
            type="search"
            className="cyber-input pl-9 h-10 text-sm"
            placeholder="Search conversations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Chat list */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
              <MessageSquare size={28} className="text-slate-600" />
            </div>
            <p className="text-slate-400 font-semibold">No conversations yet</p>
            <p className="text-slate-600 text-sm mt-1">
              Find a report and tap "Chat" to start a conversation.
            </p>
          </div>
        ) : (
          filteredChats.map((chat) => {
            const otherUid = chat.participantIds.find((id) => id !== user?.uid);
            const otherUser = otherUid ? chatUsers[otherUid] : null;
            const avatar = otherUser?.profilePicUrl || getAvatarUrl(otherUser?.name || '?', otherUid);

            return (
              <button
                key={chat.chatId}
                id={`chat-item-${chat.chatId}`}
                className="w-full flex items-center gap-3 p-4 cyber-card hover:border-slate-600 transition-all text-left"
                onClick={() => {
                  setActiveChatId(chat.chatId);
                  navigate(`/chats/${chat.chatId}`);
                }}
              >
                <div className="relative flex-shrink-0">
                  <img
                    src={avatar}
                    alt={otherUser?.name || 'User'}
                    className="w-12 h-12 rounded-xl object-cover border border-zinc-800"
                  />
                  <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-[#09090b]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <p className="text-white font-semibold text-sm truncate">
                      {otherUser?.name || 'Loading...'}
                    </p>
                    <p className="text-slate-600 text-[10px] flex-shrink-0 ml-2">
                      {timeAgo(chat.lastMessageTime)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("text-xs truncate flex-1", unreadCounts[chat.chatId] > 0 ? "text-white font-semibold" : "text-slate-500")}>
                      {chat.lastMessage || 'No messages yet'}
                    </p>
                    {unreadCounts[chat.chatId] > 0 && (
                      <span className="w-5 h-5 rounded-full bg-white text-black text-[10px] font-black flex items-center justify-center flex-shrink-0 animate-pulse">
                        {unreadCounts[chat.chatId]}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CHAT ROOM VIEW
// ─────────────────────────────────────────────────────────────────────────────

export function ChatRoomView() {
  const { chatId } = useParams<{ chatId: string }>();
  const { user } = useAuth();
  const { setActiveChatId } = useChat();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<Message[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  const [otherUser, setOtherUser] = useState<UserProfile | null>(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Mark chat as active
  useEffect(() => {
    if (chatId) setActiveChatId(chatId);
    return () => setActiveChatId(null);
  }, [chatId, setActiveChatId]);

  // Load chat metadata + other user profile
  useEffect(() => {
    if (!chatId || !user) return;
    chatsRepo.get(chatId).then(async (c) => {
      setChat(c);
      if (c) {
        const otherUid = c.participantIds.find((id) => id !== user.uid);
        if (otherUid) {
          const profile = await usersRepo.get(otherUid);
          setOtherUser(profile);
        }
      }
    });
  }, [chatId, user]);

  // Real-time message subscription
  useEffect(() => {
    if (!chatId) return;
    const unsub = chatsRepo.onMessages(chatId, (msgs) => {
      setMessages(msgs);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    });
    return unsub;
  }, [chatId]);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || !chatId || !user || sending) return;

    setInputText('');
    setSending(true);
    try {
      await chatsRepo.sendMessage(chatId, user.uid, text);
    } catch {
      toast.error('Failed to send message');
      setInputText(text);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const otherAvatar = otherUser?.profilePicUrl || getAvatarUrl(otherUser?.name || '?', otherUser?.uid);

  return (
    <div className="flex flex-col h-[calc(100vh-56px)] lg:h-[calc(100vh-56px)] max-w-2xl mx-auto">
      {/* Chat header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-[#09090b] border-b border-zinc-900 flex-shrink-0">
        <button
          className="btn-ghost p-2"
          onClick={() => navigate('/chats')}
          aria-label="Back to chats"
        >
          <ChevronLeft size={20} />
        </button>
        {otherUser ? (
          <>
            <img
              src={otherAvatar}
              alt={otherUser.name}
              className="w-9 h-9 rounded-xl border border-zinc-800"
            />
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold text-sm">{otherUser.name}</p>
              <p className="text-emerald-400 text-[10px] flex items-center gap-1">
                <Circle size={6} fill="currentColor" />
                Online
              </p>
            </div>
          </>
        ) : (
          <div className="flex-1 h-8 skeleton rounded-lg" />
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3" aria-live="polite" aria-label="Chat messages">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <MessageSquare size={32} className="text-slate-700 mb-3" />
            <p className="text-slate-500 text-sm">Start the conversation!</p>
            <p className="text-slate-700 text-xs mt-1">Messages are end-to-end encrypted.</p>
          </div>
        )}

        {messages.map((msg, idx) => {
          const isSelf = msg.senderId === user?.uid;
          const showTime =
            idx === 0 ||
            (messages[idx - 1]?.timestamp?.seconds &&
              msg.timestamp?.seconds - messages[idx - 1].timestamp.seconds > 300);

          return (
            <div key={msg.messageId || idx}>
              {showTime && (
                <div className="flex justify-center mb-2">
                  <span className="text-[10px] text-slate-600 bg-slate-800/50 px-2 py-0.5 rounded-full">
                    {msg.timestamp ? formatDateTime(msg.timestamp) : ''}
                  </span>
                </div>
              )}
              <div className={cn('flex', isSelf ? 'justify-end' : 'justify-start')}>
                {!isSelf && (
                  <img
                    src={otherAvatar}
                    alt="User"
                    className="w-7 h-7 rounded-lg mr-2 mt-auto flex-shrink-0"
                  />
                )}
                <div className={isSelf ? 'chat-bubble-sent' : 'chat-bubble-received'}>
                  {msg.text}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="px-4 py-3 bg-[#09090b] border-t border-zinc-900 flex-shrink-0 safe-bottom">
        <div className="flex gap-2">
          <textarea
            id="chat-message-input"
            className="cyber-input flex-1 resize-none py-2.5 text-sm min-h-[44px] max-h-28"
            placeholder="Type a message..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            aria-label="Message input"
          />
          <button
            id="chat-send-btn"
            className="btn-primary px-4 py-2.5 h-auto self-end rounded-xl"
            onClick={handleSend}
            disabled={!inputText.trim() || sending}
            aria-label="Send message"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
