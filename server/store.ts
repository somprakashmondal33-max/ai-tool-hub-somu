import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AdCampaign,
  AppSettings,
  BillingOrder,
  ChatThread,
  DocumentRecord,
  FeedbackItem,
  HistoryItem,
  PlanTier,
  PlayStoreConfig,
  PublicUser,
  UserRecord,
} from './types.ts';

interface DatabaseSchema {
  users: UserRecord[];
  history: HistoryItem[];
  chats: ChatThread[];
  documents: DocumentRecord[];
  ads: AdCampaign[];
  orders: BillingOrder[];
  feedback: FeedbackItem[];
  playStore: PlayStoreConfig;
  settings: AppSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'store.json');

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const DEFAULT_SETTINGS: AppSettings = {
  globalAdsEnabled: true,
  freeDailyLimit: 10,
  adFreeDailyLimit: 30,
  adFreeMonthlyInr: 99,
  adFreeLifetimeInr: 499,
  proMonthlyInr: 299,
  proLifetimeInr: 1999,
};

export function getPlanLimit(plan: PlanTier, settings: AppSettings = DEFAULT_SETTINGS): number {
  if (plan === 'pro') return 999999;
  if (plan === 'ad_free') return settings.adFreeDailyLimit;
  return settings.freeDailyLimit;
}

export function toPublicUser(user: UserRecord, settings: AppSettings = DEFAULT_SETTINGS): PublicUser {
  const today = todayDateKey();
  const dailyUsed = user.lastResetDate === today ? user.dailyUsed : 0;
  const dailyLimit = getPlanLimit(user.plan, settings);
  const remainingToday =
    user.plan === 'pro'
      ? 999999
      : Math.max(0, dailyLimit + user.bonusCredits - dailyUsed);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role ?? 'user',
    plan: user.plan,
    adsRemoved: user.adsRemoved || user.plan !== 'free',
    dailyUsed,
    dailyLimit,
    bonusCredits: user.bonusCredits,
    remainingToday,
    lastResetDate: today,
    favorites: user.favorites,
    referralCode: user.referralCode,
    referredCount: user.referredCount,
    createdAt: user.createdAt,
  };
}

function createInitialData(): DatabaseSchema {
  const today = todayDateKey();
  const adminUserId = 'usr_admin_owner';
  const demoUserId = 'usr_aman_demo';
  const now = Date.now();

  return {
    users: [
      {
        id: adminUserId,
        name: 'Somprakash (Admin)',
        email: 'somprakashm220@gmail.com',
        role: 'admin',
        passwordHash: hashPassword('admin1234'),
        plan: 'pro',
        adsRemoved: true,
        dailyUsed: 1,
        bonusCredits: 0,
        lastResetDate: today,
        favorites: ['ai-chat', 'ai-text-generator', 'ai-code-explainer'],
        referralCode: 'ADMIN01',
        referredCount: 3,
        createdAt: new Date(now - 86400000 * 5).toISOString(),
      },
      {
        id: demoUserId,
        name: 'Aman',
        email: 'aman@aitoolhub.app',
        role: 'user',
        passwordHash: hashPassword('demo1234'),
        plan: 'free',
        adsRemoved: false,
        dailyUsed: 2,
        bonusCredits: 0,
        lastResetDate: today,
        favorites: ['ai-chat', 'ai-text-generator', 'ai-code-explainer'],
        referralCode: 'AMAN2026',
        referredCount: 1,
        createdAt: new Date(now - 86400000 * 3).toISOString(),
      },
    ],
    history: [
      {
        id: 'hist_1',
        userId: demoUserId,
        toolId: 'ai-text-generator',
        toolTitle: 'AI Text Generator',
        prompt: 'Write a blog intro on AI productivity tools for creators',
        output:
          '### Why Creators Are Switching to Unified AI Workspaces\n\nModern creators juggle research, drafting, editing, and localization across a dozen browser tabs. Bringing writing, summarization, coding, and document analysis into one fast workspace eliminates context-switching and turns rough ideas into publishable drafts in seconds.',
        createdAt: new Date(now - 1000 * 60 * 18).toISOString(),
      },
      {
        id: 'hist_2',
        userId: demoUserId,
        toolId: 'ai-summarizer',
        toolTitle: 'AI Summarizer',
        prompt: 'Summarize mobile PWA Play Store publishing requirements',
        output:
          '**TL;DR:** You can ship a full-stack web app on Google Play Store using Trusted Web Activity (TWA).\n\n- **Installable Manifest:** Include 192px, 512px, and maskable icons plus `standalone` display.\n- **Digital Asset Links:** Host `/.well-known/assetlinks.json` matching your Android package name and signing SHA-256.\n- **Monetization:** Pair ad-supported free tiers with Play Billing or UPI/Card upgrades to remove ads.',
        createdAt: new Date(now - 1000 * 60 * 65).toISOString(),
      },
      {
        id: 'hist_3',
        userId: demoUserId,
        toolId: 'ai-code-explainer',
        toolTitle: 'AI Code Explainer',
        prompt: 'Explain debounce function in TypeScript',
        output:
          'A **debounce** wrapper delays running an expensive callback (like live search) until the user pauses typing for `ms` milliseconds. Every new keystroke clears the previous timer and schedules a fresh one.',
        createdAt: new Date(now - 1000 * 60 * 180).toISOString(),
      },
    ],
    chats: [
      {
        id: 'chat_default',
        userId: demoUserId,
        title: 'App Launch & Monetization Plan',
        messages: [
          {
            id: 'msg_1',
            role: 'user',
            content: 'How should I launch AI Tool Hub on Play Store with ads and paid ad removal?',
            createdAt: new Date(now - 1000 * 60 * 40).toISOString(),
          },
          {
            id: 'msg_2',
            role: 'assistant',
            content:
              'Here is the cleanest launch blueprint:\n\n1. **Free Ad-Supported Tier**: Give users 10 daily credits with lightweight banner ads and optional rewarded ads (+3 bonus credits).\n2. **Low-Friction Ad Removal Pass**: Offer a dedicated **Ad-Free Pass** (₹99 / $1.99) alongside **Pro Unlimited** (₹299 / $4.99) so users who simply hate ads convert easily.\n3. **Play Store Packaging (TWA)**: Package your live HTTPS URL with Bubblewrap or PWABuilder, and configure `/.well-known/assetlinks.json` right from the **Admin Console**.',
            createdAt: new Date(now - 1000 * 60 * 39).toISOString(),
          },
        ],
        updatedAt: new Date(now - 1000 * 60 * 39).toISOString(),
      },
    ],
    documents: [],
    ads: [
      {
        id: 'ad_semrush',
        sponsor: 'SEMRUSH',
        headline: 'Grow Your Traffic With Powerful SEO Tools',
        subtext: 'Keyword research, site audits, and competitor insights in one dashboard.',
        ctaText: 'Try For Free',
        targetUrl: 'https://www.semrush.com',
        badgeText: 'Sponsored',
        accentHex: '#F97316',
        active: true,
        impressions: 124,
        clicks: 9,
      },
      {
        id: 'ad_cloudstack',
        sponsor: 'CLOUDNODE',
        headline: 'Deploy Node.js & Android Backends in 30 Seconds',
        subtext: 'Auto-scaling containers, managed SSL, and global edge routing.',
        ctaText: 'Start Free',
        targetUrl: 'https://cloud.google.com/run',
        badgeText: 'Sponsored',
        accentHex: '#0EA5E9',
        active: true,
        impressions: 88,
        clicks: 5,
      },
      {
        id: 'ad_playconsole',
        sponsor: 'APPGROWTH',
        headline: 'Boost Google Play Store Downloads With ASO',
        subtext: 'Optimize screenshots, localized descriptions, and conversion funnels.',
        ctaText: 'Explore ASO',
        targetUrl: 'https://play.google.com/console',
        badgeText: 'Sponsored',
        accentHex: '#8B5CF6',
        active: true,
        impressions: 67,
        clicks: 4,
      },
    ],
    orders: [],
    feedback: [],
    playStore: {
      packageName: 'com.aitoolhub.app',
      sha256Fingerprint: 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
      admobBannerId: 'ca-app-pub-3940256099942544/6300978111',
      admobInterstitialId: 'ca-app-pub-3940256099942544/1033173712',
      playBillingSkuAdFree: 'ad_free_pass_monthly',
      playBillingSkuPro: 'pro_unlimited_monthly',
    },
    settings: DEFAULT_SETTINGS,
  };
}

class StoreManager {
  private db: DatabaseSchema;

  constructor() {
    this.db = this.load();
  }

  private load(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DB_PATH)) {
        const initial = createInitialData();
        fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
        return initial;
      }
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const fallback = createInitialData();

      // Ensure an admin account always exists in migrated stores
      const users = (parsed.users ?? fallback.users).map((u) => ({
        ...u,
        role: u.role ?? (u.email === 'somprakashm220@gmail.com' ? 'admin' : 'user'),
      }));
      if (!users.some((u) => u.role === 'admin')) {
        users.unshift(fallback.users[0]);
      }

      const ads = (parsed.ads ?? fallback.ads).map((a) => ({
        ...a,
        active: a.active !== undefined ? a.active : true,
      }));

      return {
        users,
        history: parsed.history ?? fallback.history,
        chats: parsed.chats ?? fallback.chats,
        documents: parsed.documents ?? fallback.documents,
        ads,
        orders: parsed.orders ?? fallback.orders,
        feedback: parsed.feedback ?? fallback.feedback,
        playStore: parsed.playStore ?? fallback.playStore,
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      };
    } catch {
      return createInitialData();
    }
  }

  private save(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_PATH);
  }

  private ensureFreshDay(user: UserRecord): void {
    const today = todayDateKey();
    if (user.lastResetDate !== today) {
      user.dailyUsed = 0;
      user.lastResetDate = today;
      this.save();
    }
  }

  getSettings(): AppSettings {
    return this.db.settings;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.db.settings = {
      ...this.db.settings,
      ...patch,
    };
    this.save();
    return this.db.settings;
  }

  getDefaultDemoUser(): UserRecord {
    const demo = this.db.users.find((u) => u.role === 'user') ?? this.db.users[0];
    this.ensureFreshDay(demo);
    return demo;
  }

  getAdminUser(): UserRecord {
    const admin = this.db.users.find((u) => u.role === 'admin') ?? this.db.users[0];
    this.ensureFreshDay(admin);
    return admin;
  }

  getUserById(id: string): UserRecord | undefined {
    const user = this.db.users.find((u) => u.id === id);
    if (user) this.ensureFreshDay(user);
    return user;
  }

  getUserByEmail(email: string): UserRecord | undefined {
    const normalized = email.trim().toLowerCase();
    const user = this.db.users.find((u) => u.email.toLowerCase() === normalized);
    if (user) this.ensureFreshDay(user);
    return user;
  }

  createUser(name: string, email: string, password: string): UserRecord {
    const normalized = email.trim().toLowerCase();
    const id = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const codePrefix = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'USER';
    const user: UserRecord = {
      id,
      name: name.trim(),
      email: normalized,
      role: 'user',
      passwordHash: hashPassword(password),
      plan: 'free',
      adsRemoved: false,
      dailyUsed: 0,
      bonusCredits: 0,
      lastResetDate: todayDateKey(),
      favorites: ['ai-chat', 'ai-text-generator'],
      referralCode: `${codePrefix}${Math.floor(1000 + Math.random() * 9000)}`,
      referredCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.db.users.push(user);
    this.save();
    return user;
  }

  syncFirebaseUser(input: {
    uid: string;
    name: string;
    email: string;
    emailVerified: boolean;
    plan?: PlanTier;
    adsRemoved?: boolean;
    dailyUsed?: number;
    bonusCredits?: number;
    favorites?: string[];
    referralCode?: string;
    referredCount?: number;
  }): UserRecord {
    const normalizedEmail = input.email.trim().toLowerCase();
    const isAdmin = normalizedEmail === 'somprakashm220@gmail.com' && input.emailVerified;
    const today = todayDateKey();
    let user = this.db.users.find((u) => u.id === input.uid);

    if (!user) {
      user = {
        id: input.uid,
        name: input.name.trim() || normalizedEmail.split('@')[0] || 'User',
        email: normalizedEmail,
        role: isAdmin ? 'admin' : 'user',
        passwordHash: '',
        plan: isAdmin ? 'pro' : input.plan ?? 'free',
        adsRemoved: isAdmin ? true : Boolean(input.adsRemoved || (input.plan && input.plan !== 'free')),
        dailyUsed: typeof input.dailyUsed === 'number' ? Math.max(0, Math.round(input.dailyUsed)) : 0,
        bonusCredits:
          typeof input.bonusCredits === 'number' ? Math.max(0, Math.round(input.bonusCredits)) : 0,
        lastResetDate: today,
        favorites: Array.isArray(input.favorites) ? input.favorites : ['ai-chat', 'ai-text-generator'],
        referralCode: input.referralCode || `USER${Math.floor(1000 + Math.random() * 9000)}`,
        referredCount:
          typeof input.referredCount === 'number' ? Math.max(0, Math.round(input.referredCount)) : 0,
        createdAt: new Date().toISOString(),
      };
      this.db.users.push(user);
    } else {
      user.name = input.name.trim() || user.name;
      user.email = normalizedEmail || user.email;
      user.role = isAdmin ? 'admin' : user.role;
      if (input.plan) {
        user.plan = input.plan;
      } else if (isAdmin) {
        user.plan = 'pro';
      }
      if (typeof input.adsRemoved === 'boolean') {
        user.adsRemoved = input.adsRemoved || user.plan !== 'free';
      }
      if (typeof input.dailyUsed === 'number') {
        user.dailyUsed = Math.max(0, Math.round(input.dailyUsed));
        user.lastResetDate = today;
      }
      if (typeof input.bonusCredits === 'number') {
        user.bonusCredits = Math.max(0, Math.round(input.bonusCredits));
      }
      if (Array.isArray(input.favorites)) {
        user.favorites = input.favorites;
      }
      if (input.referralCode) {
        user.referralCode = input.referralCode;
      }
    }

    this.save();
    return user;
  }

  canUseCredit(userId: string): { allowed: boolean; publicUser: PublicUser } {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    const pub = toPublicUser(user, this.db.settings);
    if (user.plan === 'pro') return { allowed: true, publicUser: pub };
    return { allowed: pub.remainingToday > 0, publicUser: pub };
  }

  consumeCredit(userId: string): PublicUser {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    this.ensureFreshDay(user);
    if (user.plan !== 'pro') {
      user.dailyUsed += 1;
      this.save();
    }
    return toPublicUser(user, this.db.settings);
  }

  grantBonusCredits(userId: string, amount: number): PublicUser {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    user.bonusCredits += amount;
    this.save();
    return toPublicUser(user, this.db.settings);
  }

  redeemReferral(userId: string, code: string): { ok: boolean; message: string; user: PublicUser } {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      return { ok: false, message: 'Enter a valid referral code.', user: toPublicUser(user, this.db.settings) };
    }
    if (cleaned === user.referralCode) {
      return { ok: false, message: 'You cannot redeem your own referral code.', user: toPublicUser(user, this.db.settings) };
    }
    const referrer = this.db.users.find((u) => u.referralCode === cleaned);
    if (referrer) {
      referrer.referredCount += 1;
      referrer.bonusCredits += 5;
    }
    user.bonusCredits += 5;
    this.save();
    return {
      ok: true,
      message: '+5 bonus AI generations added to your account.',
      user: toPublicUser(user, this.db.settings),
    };
  }

  toggleFavorite(userId: string, toolId: string): string[] {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    if (user.favorites.includes(toolId)) {
      user.favorites = user.favorites.filter((id) => id !== toolId);
    } else {
      user.favorites.push(toolId);
    }
    this.save();
    return user.favorites;
  }

  getHistory(userId: string): HistoryItem[] {
    return this.db.history
      .filter((h) => h.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
  }

  addHistory(entry: Omit<HistoryItem, 'id' | 'createdAt'>): HistoryItem {
    const item: HistoryItem = {
      ...entry,
      id: `hist_${crypto.randomBytes(6).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.db.history.unshift(item);
    if (this.db.history.length > 300) {
      this.db.history = this.db.history.slice(0, 300);
    }
    this.save();
    return item;
  }

  deleteHistory(userId: string, historyId: string): void {
    this.db.history = this.db.history.filter(
      (h) => !(h.id === historyId && h.userId === userId),
    );
    this.save();
  }

  getChats(userId: string): ChatThread[] {
    return this.db.chats
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getChatById(userId: string, chatId: string): ChatThread | undefined {
    return this.db.chats.find((c) => c.id === chatId && c.userId === userId);
  }

  upsertChatMessage(
    userId: string,
    chatId: string | undefined,
    userText: string,
    assistantText: string,
  ): ChatThread {
    const now = new Date().toISOString();
    let thread = chatId ? this.getChatById(userId, chatId) : undefined;
    if (!thread) {
      thread = {
        id: `chat_${crypto.randomBytes(5).toString('hex')}`,
        userId,
        title: userText.slice(0, 48) || 'New AI Chat',
        messages: [],
        updatedAt: now,
      };
      this.db.chats.unshift(thread);
    }
    thread.messages.push(
      {
        id: `m_${crypto.randomBytes(4).toString('hex')}`,
        role: 'user',
        content: userText,
        createdAt: now,
      },
      {
        id: `m_${crypto.randomBytes(4).toString('hex')}`,
        role: 'assistant',
        content: assistantText,
        createdAt: new Date().toISOString(),
      },
    );
    thread.updatedAt = new Date().toISOString();
    this.save();
    return thread;
  }

  getDocuments(userId: string): DocumentRecord[] {
    return this.db.documents
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addDocument(doc: Omit<DocumentRecord, 'id' | 'createdAt'>): DocumentRecord {
    const record: DocumentRecord = {
      ...doc,
      id: `doc_${crypto.randomBytes(5).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.db.documents.unshift(record);
    this.save();
    return record;
  }

  getServeAd(indexHint?: number): AdCampaign | null {
    if (!this.db.settings.globalAdsEnabled) return null;
    const activeAds = this.db.ads.filter((a) => a.active);
    if (activeAds.length === 0) return null;
    const idx =
      typeof indexHint === 'number'
        ? Math.abs(indexHint) % activeAds.length
        : Math.floor(Math.random() * activeAds.length);
    const ad = activeAds[idx];
    ad.impressions += 1;
    this.save();
    return ad;
  }

  trackAdClick(adId: string): AdCampaign | undefined {
    const ad = this.db.ads.find((a) => a.id === adId);
    if (ad) {
      ad.clicks += 1;
      this.save();
    }
    return ad;
  }

  createAdCampaign(input: {
    sponsor: string;
    headline: string;
    subtext: string;
    ctaText: string;
    targetUrl: string;
    accentHex?: string;
  }): AdCampaign {
    const campaign: AdCampaign = {
      id: `ad_${crypto.randomBytes(4).toString('hex')}`,
      sponsor: input.sponsor.trim().toUpperCase(),
      headline: input.headline.trim(),
      subtext: input.subtext.trim(),
      ctaText: input.ctaText.trim() || 'Learn More',
      targetUrl: input.targetUrl.trim() || 'https://example.com',
      badgeText: 'Sponsored',
      accentHex: input.accentHex || '#8B5CF6',
      active: true,
      impressions: 0,
      clicks: 0,
    };
    this.db.ads.unshift(campaign);
    this.save();
    return campaign;
  }

  toggleAdCampaign(adId: string): AdCampaign | undefined {
    const ad = this.db.ads.find((a) => a.id === adId);
    if (ad) {
      ad.active = !ad.active;
      this.save();
    }
    return ad;
  }

  deleteAdCampaign(adId: string): void {
    this.db.ads = this.db.ads.filter((a) => a.id !== adId);
    this.save();
  }

  upgradePlan(
    userId: string,
    plan: Exclude<PlanTier, 'free'>,
    billingCycle: 'monthly' | 'lifetime',
    paymentMethod: 'upi' | 'google_play' | 'card',
  ): { user: PublicUser; order: BillingOrder } {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    const s = this.db.settings;
    const priceInr =
      plan === 'ad_free'
        ? billingCycle === 'lifetime'
          ? s.adFreeLifetimeInr
          : s.adFreeMonthlyInr
        : billingCycle === 'lifetime'
          ? s.proLifetimeInr
          : s.proMonthlyInr;
    const priceUsd = Math.round((priceInr / 50) * 100) / 100;

    user.plan = plan;
    user.adsRemoved = true;

    const order: BillingOrder = {
      id: `ord_${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      userId: user.id,
      plan,
      billingCycle,
      amountInr: priceInr,
      amountUsd: priceUsd,
      paymentMethod,
      status: 'paid',
      createdAt: new Date().toISOString(),
    };
    this.db.orders.unshift(order);
    this.save();

    return { user: toPublicUser(user, s), order };
  }

  adminUpdateUser(
    targetUserId: string,
    patch: { plan?: PlanTier; adsRemoved?: boolean; addBonusCredits?: number },
  ): PublicUser | undefined {
    const user = this.getUserById(targetUserId);
    if (!user) return undefined;
    if (patch.plan) {
      user.plan = patch.plan;
      user.adsRemoved = patch.plan !== 'free' ? true : Boolean(patch.adsRemoved);
    }
    if (typeof patch.adsRemoved === 'boolean') {
      user.adsRemoved = patch.adsRemoved;
    }
    if (typeof patch.addBonusCredits === 'number' && patch.addBonusCredits !== 0) {
      user.bonusCredits = Math.max(0, user.bonusCredits + patch.addBonusCredits);
    }
    this.save();
    return toPublicUser(user, this.db.settings);
  }

  downgradeToFreeDemo(userId: string): PublicUser {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    user.plan = 'free';
    user.adsRemoved = false;
    this.save();
    return toPublicUser(user, this.db.settings);
  }

  getOrders(userId: string): BillingOrder[] {
    return this.db.orders.filter((o) => o.userId === userId);
  }

  addFeedback(userId: string, category: string, message: string): FeedbackItem {
    const item: FeedbackItem = {
      id: `fb_${crypto.randomBytes(4).toString('hex')}`,
      userId,
      category,
      message,
      createdAt: new Date().toISOString(),
    };
    this.db.feedback.unshift(item);
    this.save();
    return item;
  }

  getPlayStoreConfig(): PlayStoreConfig {
    return this.db.playStore;
  }

  updatePlayStoreConfig(update: Partial<PlayStoreConfig>): PlayStoreConfig {
    this.db.playStore = {
      ...this.db.playStore,
      ...update,
    };
    this.save();
    return this.db.playStore;
  }

  getUserSummary(userId: string) {
    const user = this.getUserById(userId) ?? this.getDefaultDemoUser();
    return {
      userGenerations: this.db.history.filter((h) => h.userId === user.id).length,
      userDocuments: this.db.documents.filter((d) => d.userId === user.id).length,
      recentOrders: this.getOrders(user.id),
      playStorePackage: this.db.playStore.packageName,
    };
  }

  getAdminOverview() {
    const totalImpressions = this.db.ads.reduce((acc, a) => acc + a.impressions, 0);
    const totalClicks = this.db.ads.reduce((acc, a) => acc + a.clicks, 0);
    const totalRevenueInr = this.db.orders.reduce((acc, o) => acc + o.amountInr, 0);

    return {
      totalUsers: this.db.users.length,
      totalGenerations: this.db.history.length,
      totalDocuments: this.db.documents.length,
      totalAdImpressions: totalImpressions,
      totalAdClicks: totalClicks,
      estimatedAdRevenueInr: Math.round((totalImpressions * 0.45 + totalClicks * 4.2) * 100) / 100,
      totalSubscriptionRevenueInr: totalRevenueInr,
      users: this.db.users.map((u) => toPublicUser(u, this.db.settings)),
      adCampaigns: this.db.ads,
      orders: this.db.orders.slice(0, 50),
      feedback: this.db.feedback.slice(0, 50),
      playStore: this.db.playStore,
      settings: this.db.settings,
    };
  }
}

export const store = new StoreManager();
