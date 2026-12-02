import React, { useEffect, useRef, useState } from 'react';
import { Bot, Gift, Loader2, MessageSquarePlus, Send, Sparkles, User } from 'lucide-react';
import { api } from '../api';
import { auth } from '../firebase';
import {
  loadChatsFromFirestore,
  saveChatToFirestore,
  saveHistoryToFirestore,
  updateUserUsageInFirestore,
} from '../services/firestoreSync';
import { ChatThread, HistoryItem, PublicUser } from '../types';
import { MarkdownOutput } from './MarkdownOutput';

export const ChatWorkspace: React.FC<{
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onHistoryAdded?: (item: HistoryItem) => void;
  onWatchRewardedAd: () => void;
  onRequireUpgrade: () => void;
}> = ({ user, onUserUpdated, onHistoryAdded, onWatchRewardedAd, onRequireUpgrade }) => {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [streamingReply, setStreamingReply] = useState('');
  const [pendingUserMsg, setPendingUserMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fbUser = auth.currentUser;
    if (fbUser && fbUser.uid === user.id) {
      loadChatsFromFirestore(fbUser.uid)
        .then((chats) => {
          setThreads(chats);
          setActiveThreadId(chats[0]?.id);
        })
        .catch(() => {});
      return;
    }
    api
      .getChats()
      .then((res) => {
        setThreads(res.chats);
        setActiveThreadId(res.chats[0]?.id);
      })
      .catch(() => {});
  }, [user.id]);

  const activeThread = threads.find((t) => t.id === activeThreadId);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, streamingReply]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;

    setSending(true);
    setError(null);
    setQuotaReached(false);
    setPendingUserMsg(text);
    setStreamingReply('');
    if (!customText) setInput('');

    try {
      await api.streamChat(
        { chatId: activeThreadId, message: text },
        {
          onChunk: (chunk) => {
            setStreamingReply((prev) => prev + chunk);
          },
          onDone: async (updatedThread, updatedUser) => {
            setThreads((prev) => {
              const exists = prev.some((t) => t.id === updatedThread.id);
              if (exists) {
                return prev.map((t) => (t.id === updatedThread.id ? updatedThread : t));
              }
              return [updatedThread, ...prev];
            });
            setActiveThreadId(updatedThread.id);
            setPendingUserMsg(null);
            setStreamingReply('');
            onUserUpdated(updatedUser);

            const fbUser = auth.currentUser;
            if (fbUser && fbUser.uid === updatedUser.id) {
              const lastAssistant =
                [...updatedThread.messages].reverse().find((m) => m.role === 'assistant')?.content ||
                '';
              await Promise.all([
                saveChatToFirestore(fbUser.uid, updatedThread),
                updateUserUsageInFirestore(
                  fbUser.uid,
                  updatedUser.dailyUsed,
                  updatedUser.bonusCredits,
                ),
                lastAssistant
                  ? saveHistoryToFirestore(fbUser.uid, {
                      userId: fbUser.uid,
                      toolId: 'ai-chat',
                      toolTitle: 'AI Chat',
                      prompt: text.slice(0, 160),
                      output: lastAssistant,
                    }).then((h) => onHistoryAdded?.(h))
                  : Promise.resolve(),
              ]).catch(() => {});
            }
          },
        },
      );
    } catch (err) {
      const eObj = err as Error & { status?: number; code?: string };
      setError(eObj.message || 'Failed to send message.');
      if (eObj.status === 402 || eObj.code === 'QUOTA_EXCEEDED') {
        setQuotaReached(true);
      }
      setPendingUserMsg(null);
      setStreamingReply('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 min-h-[600px]">
      {/* Thread List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveThreadId(undefined);
            setError(null);
          }}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
        >
          <MessageSquarePlus className="w-4 h-4" />
          New Chat
        </button>
        <div className="mt-1 space-y-1 overflow-y-auto max-h-[460px]">
          {threads.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveThreadId(t.id)}
              className={`w-full text-left rounded-xl px-3 py-2 text-xs transition-colors truncate ${
                t.id === activeThreadId
                  ? 'bg-violet-600/15 text-violet-600 dark:text-violet-300 font-semibold border border-violet-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              {t.title}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Viewport */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeThread?.title ?? 'New AI Chat'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Real-time streaming · {user.plan === 'pro' ? 'Unlimited' : `${user.remainingToday} credits left`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[480px]">
          {!activeThread && !pendingUserMsg && (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Start a conversation with AI Tool Hub Assistant
              </p>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                {[
                  'Write a Play Store description for my app',
                  'Explain React useEffect cleanup simply',
                  'Translate "Welcome to our app" to Bengali and Hindi',
                ].map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => handleSend(starter)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:border-violet-500/50 transition-colors"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeThread?.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="h-8 w-8 shrink-0 rounded-lg bg-violet-600/20 text-violet-400 flex items-center justify-center mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-100 dark:bg-[#0B0F1E] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <MarkdownOutput content={msg.content} />
                )}
              </div>
              {msg.role === 'user' && (
                <div className="h-8 w-8 shrink-0 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {pendingUserMsg && (
            <div className="flex gap-3 justify-end">
              <div className="max-w-[85%] rounded-2xl px-4 py-3 text-sm bg-violet-600 text-white">
                <p className="whitespace-pre-wrap">{pendingUserMsg}</p>
              </div>
              <div className="h-8 w-8 shrink-0 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center mt-0.5">
                <User className="w-4 h-4" />
              </div>
            </div>
          )}

          {(streamingReply || sending) && (
            <div className="flex gap-3 justify-start">
              <div className="h-8 w-8 shrink-0 rounded-lg bg-violet-600/20 text-violet-400 flex items-center justify-center mt-0.5">
                <Bot className="w-4 h-4" />
              </div>
              <div className="max-w-[85%] rounded-2xl px-4 py-3 bg-slate-100 dark:bg-[#0B0F1E] border border-slate-200 dark:border-slate-800">
                {streamingReply ? (
                  <MarkdownOutput content={streamingReply} />
                ) : (
                  <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Thinking...
                  </span>
                )}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-5 mb-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-red-400">{error}</span>
            {quotaReached && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onWatchRewardedAd}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Gift className="w-3 h-3" />
                  +3 Credits Ad
                </button>
                <button
                  type="button"
                  onClick={onRequireUpgrade}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Sparkles className="w-3 h-3" />
                  Upgrade
                </button>
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message AI Assistant..."
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center justify-center h-10 px-4 rounded-xl bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50 transition-colors"
            aria-label="Send message"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
};
