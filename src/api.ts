import {
  AccountSummary,
  AdCampaign,
  AdminOverview,
  AITool,
  AppSettings,
  BillingOrder,
  ChatThread,
  DocumentRecord,
  HistoryItem,
  PlanTier,
  PlayStoreConfig,
  PublicUser,
} from './types';

const TOKEN_KEY = 'ai_tool_hub_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage failures
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data as T;
}

export const api = {
  getMe: async () => {
    const res = await apiFetch<{ user: PublicUser; token: string; settings: AppSettings }>(
      '/api/auth/me',
    );
    setAuthToken(res.token);
    return { user: res.user, settings: res.settings };
  },
  getSettings: () => apiFetch<{ settings: AppSettings }>('/api/settings'),
  login: async (email: string, password: string) => {
    const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    return res.user;
  },
  register: async (name: string, email: string, password: string) => {
    const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    setAuthToken(res.token);
    return res.user;
  },
  switchToDemo: async () => {
    const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/demo', {
      method: 'POST',
    });
    setAuthToken(res.token);
    return res.user;
  },
  switchToAdmin: async () => {
    const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/admin-session', {
      method: 'POST',
    });
    setAuthToken(res.token);
    return res.user;
  },
  syncFirebaseUser: async (payload: {
    idToken: string;
    name?: string;
    plan?: PlanTier;
    adsRemoved?: boolean;
    dailyUsed?: number;
    bonusCredits?: number;
    favorites?: string[];
    referralCode?: string;
    referredCount?: number;
    settings?: AppSettings;
  }) => {
    const res = await apiFetch<{ user: PublicUser; token: string; settings: AppSettings }>(
      '/api/auth/firebase-sync',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    setAuthToken(res.token);
    return res;
  },
  getTools: () => apiFetch<{ tools: AITool[] }>('/api/tools'),
  runTool: (toolId: string, prompt: string, options?: Record<string, string>) =>
    apiFetch<{
      output: string;
      historyItem: HistoryItem;
      user: PublicUser;
      shouldShowInterstitial: boolean;
    }>(`/api/tools/${toolId}/run`, {
      method: 'POST',
      body: JSON.stringify({ prompt, options }),
    }),
  toggleFavorite: (toolId: string) =>
    apiFetch<{ favorites: string[] }>('/api/tools/favorite', {
      method: 'POST',
      body: JSON.stringify({ toolId }),
    }),
  getHistory: () => apiFetch<{ history: HistoryItem[] }>('/api/history'),
  deleteHistory: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/history/${id}`, { method: 'DELETE' }),
  getChats: () => apiFetch<{ chats: ChatThread[] }>('/api/chats'),
  streamChat: async (
    params: { chatId?: string; message: string },
    callbacks: {
      onChunk: (chunk: string) => void;
      onDone: (chat: ChatThread, user: PublicUser) => void;
    },
  ) => {
    const token = getAuthToken();
    const res = await fetch('/api/chats/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const err = new Error(errData.error || 'Chat request failed') as Error & {
        status?: number;
        code?: string;
      };
      err.status = res.status;
      err.code = errData.code;
      throw err;
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('Streaming not supported');
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.replace(/^data:\s*/, '').trim();
        if (!trimmed) continue;
        const parsed = JSON.parse(trimmed);
        if (parsed.type === 'chunk') {
          callbacks.onChunk(parsed.text);
        } else if (parsed.type === 'done') {
          callbacks.onDone(parsed.chat, parsed.user);
        } else if (parsed.type === 'error') {
          throw new Error(parsed.error || 'Stream error');
        }
      }
    }
  },
  getDocuments: () => apiFetch<{ documents: DocumentRecord[] }>('/api/documents'),
  analyzeDocument: (payload: {
    fileName: string;
    fileSizeBytes: number;
    base64Data: string;
    question: string;
  }) =>
    apiFetch<{ document: DocumentRecord; user: PublicUser }>('/api/documents/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  serveAd: (slot = 0) =>
    apiFetch<{ showAds: boolean; ad: AdCampaign | null }>(`/api/ads/serve?slot=${slot}`),
  clickAd: (adId: string) =>
    apiFetch<{ ok: boolean }>(`/api/ads/${adId}/click`, { method: 'POST' }),
  claimRewardedAd: () =>
    apiFetch<{ ok: boolean; creditsAdded: number; user: PublicUser }>('/api/ads/reward', {
      method: 'POST',
    }),
  checkout: (payload: {
    plan: Exclude<PlanTier, 'free'>;
    billingCycle: 'monthly' | 'lifetime';
    paymentMethod: 'upi' | 'google_play' | 'card';
  }) =>
    apiFetch<{ ok: boolean; user: PublicUser; order: BillingOrder }>('/api/billing/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resetDemoPlan: () =>
    apiFetch<{ ok: boolean; user: PublicUser }>('/api/billing/reset-demo', {
      method: 'POST',
    }),
  getOrders: () => apiFetch<{ orders: BillingOrder[] }>('/api/billing/orders'),
  getAccountSummary: () => apiFetch<{ summary: AccountSummary }>('/api/account/summary'),
  redeemReferral: (code: string) =>
    apiFetch<{ ok: boolean; message: string; user: PublicUser }>('/api/referral/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  submitFeedback: (category: string, message: string) =>
    apiFetch<{ ok: boolean }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify({ category, message }),
    }),

  // Admin APIs
  getAdminOverview: () => apiFetch<{ overview: AdminOverview }>('/api/admin/overview'),
  adminUpdateUser: (
    userId: string,
    patch: { plan?: PlanTier; adsRemoved?: boolean; addBonusCredits?: number },
  ) =>
    apiFetch<{ user: PublicUser }>(`/api/admin/users/${userId}`, {
      method: 'POST',
      body: JSON.stringify(patch),
    }),
  adminCreateAd: (payload: {
    sponsor: string;
    headline: string;
    subtext: string;
    ctaText: string;
    targetUrl: string;
    accentHex?: string;
  }) =>
    apiFetch<{ campaign: AdCampaign }>('/api/admin/ads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminToggleAd: (adId: string) =>
    apiFetch<{ campaign: AdCampaign }>(`/api/admin/ads/${adId}/toggle`, {
      method: 'PATCH',
    }),
  adminDeleteAd: (adId: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/ads/${adId}`, {
      method: 'DELETE',
    }),
  adminUpdateSettings: (patch: Partial<AppSettings>) =>
    apiFetch<{ settings: AppSettings }>('/api/admin/settings', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),
  adminUpdatePlayStore: (cfg: Partial<PlayStoreConfig>) =>
    apiFetch<{ playStore: PlayStoreConfig }>('/api/admin/playstore', {
      method: 'POST',
      body: JSON.stringify(cfg),
    }),
};
