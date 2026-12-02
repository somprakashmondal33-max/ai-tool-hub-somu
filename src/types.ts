export type PlanTier = 'free' | 'ad_free' | 'pro';
export type UserRole = 'admin' | 'user';

export type ToolCategory =
  | 'All'
  | 'Writing'
  | 'Education'
  | 'Coding'
  | 'Productivity'
  | 'Images'
  | 'Documents'
  | 'Business'
  | 'Other';

export interface ToolOptionField {
  key: string;
  label: string;
  choices: string[];
  defaultValue: string;
}

export interface AITool {
  id: string;
  title: string;
  description: string;
  category: Exclude<ToolCategory, 'All'>;
  accentColor: string;
  iconName: string;
  placeholder: string;
  samplePrompt: string;
  options?: ToolOptionField[];
  isSvgVisual?: boolean;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  plan: PlanTier;
  adsRemoved: boolean;
  dailyUsed: number;
  dailyLimit: number;
  bonusCredits: number;
  remainingToday: number;
  lastResetDate: string;
  favorites: string[];
  referralCode: string;
  referredCount: number;
  createdAt?: string;
}

export interface HistoryItem {
  id: string;
  userId: string;
  toolId: string;
  toolTitle: string;
  prompt: string;
  output: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  userId: string;
  title: string;
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    createdAt: string;
  }>;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  fileName: string;
  fileSizeBytes: number;
  question: string;
  analysis: string;
  createdAt: string;
}

export interface AdCampaign {
  id: string;
  sponsor: string;
  headline: string;
  subtext: string;
  ctaText: string;
  targetUrl: string;
  badgeText: string;
  accentHex: string;
  active: boolean;
  impressions: number;
  clicks: number;
}

export interface BillingOrder {
  id: string;
  userId: string;
  plan: Exclude<PlanTier, 'free'>;
  billingCycle: 'monthly' | 'lifetime';
  amountInr: number;
  amountUsd: number;
  paymentMethod: 'upi' | 'google_play' | 'card';
  status: 'paid';
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  userId: string;
  category: string;
  message: string;
  createdAt: string;
}

export interface PlayStoreConfig {
  packageName: string;
  sha256Fingerprint: string;
  admobBannerId: string;
  admobInterstitialId: string;
  playBillingSkuAdFree: string;
  playBillingSkuPro: string;
}

export interface AppSettings {
  globalAdsEnabled: boolean;
  freeDailyLimit: number;
  adFreeDailyLimit: number;
  adFreeMonthlyInr: number;
  adFreeLifetimeInr: number;
  proMonthlyInr: number;
  proLifetimeInr: number;
}

export interface AccountSummary {
  userGenerations: number;
  userDocuments: number;
  recentOrders: BillingOrder[];
  playStorePackage: string;
}

export interface AdminOverview {
  totalUsers: number;
  totalGenerations: number;
  totalDocuments: number;
  totalAdImpressions: number;
  totalAdClicks: number;
  estimatedAdRevenueInr: number;
  totalSubscriptionRevenueInr: number;
  users: PublicUser[];
  adCampaigns: AdCampaign[];
  orders: BillingOrder[];
  feedback: FeedbackItem[];
  playStore: PlayStoreConfig;
  settings: AppSettings;
}

export type ActiveNav =
  | 'home'
  | 'tools'
  | 'chat'
  | 'favorites'
  | 'history'
  | 'documents'
  | 'dashboard';
