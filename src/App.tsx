import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  FileText,
  Flame,
  History as HistoryIcon,
  Home,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  MessageSquare,
  MessageSquareText,
  Moon,
  Search,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { api } from './api';
import { ChatWorkspace } from './components/ChatWorkspace';
import { DashboardPlayStore } from './components/DashboardPlayStore';
import { DocumentsWorkspace } from './components/DocumentsWorkspace';
import {
  AdInterstitialModal,
  AuthModal,
  FeedbackModal,
  PricingCheckoutModal,
} from './components/MonetizationModals';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { GiftBoxGraphic, HeroRobotMascot, ToolIconBadge } from './components/RobotMascot';
import { ToolWorkspace } from './components/ToolWorkspace';
import { auth } from './firebase';
import {
  deleteHistoryFromFirestore,
  ensureUserProfileInFirestore,
  incrementAdMetricInFirestore,
  loadActiveAdsFromFirestore,
  loadAppConfigFromFirestore,
  loadHistoryFromFirestore,
  saveHistoryToFirestore,
  updateFavoritesInFirestore,
  updateUserUsageInFirestore,
} from './services/firestoreSync';
import {
  ActiveNav,
  AdCampaign,
  AITool,
  AppSettings,
  HistoryItem,
  PlanTier,
  PublicUser,
  ToolCategory,
} from './types';

const DEFAULT_SETTINGS: AppSettings = {
  globalAdsEnabled: true,
  freeDailyLimit: 10,
  adFreeDailyLimit: 30,
  adFreeMonthlyInr: 99,
  adFreeLifetimeInr: 499,
  proMonthlyInr: 299,
  proLifetimeInr: 1999,
};

const CATEGORIES: ToolCategory[] = [
  'All',
  'Writing',
  'Education',
  'Coding',
  'Productivity',
  'Images',
  'Documents',
  'Business',
  'Other',
];

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

function getCountdownToUtcMidnight(): string {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  );
  const diff = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diff / 3600)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
  const s = String(diff % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeNav, setActiveNav] = useState<ActiveNav>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [tools, setTools] = useState<AITool[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [bannerAd, setBannerAd] = useState<AdCampaign | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory>('All');
  const [activeTool, setActiveTool] = useState<AITool | null>(null);
  const [prefillPrompt, setPrefillPrompt] = useState('');
  const [prefillOutput, setPrefillOutput] = useState('');

  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingInitialPlan, setPricingInitialPlan] = useState<Exclude<PlanTier, 'free'>>('ad_free');
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adModalMode, setAdModalMode] = useState<'interstitial' | 'rewarded'>('interstitial');
  const [authOpen, setAuthOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const [referralInput, setReferralInput] = useState('');
  const [referralMsg, setReferralMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [resetTimer, setResetTimer] = useState(getCountdownToUtcMidnight());
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const id = setInterval(() => setResetTimer(getCountdownToUtcMidnight()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const refreshBannerAd = async (u: PublicUser, currentSettings: AppSettings = settings) => {
    if (u.adsRemoved || !currentSettings.globalAdsEnabled) {
      setBannerAd(null);
      return;
    }
    if (auth.currentUser && auth.currentUser.uid === u.id) {
      const fsAds = await loadActiveAdsFromFirestore();
      if (fsAds.length > 0) {
        const picked = fsAds[Math.floor(Math.random() * fsAds.length)];
        setBannerAd(picked);
        incrementAdMetricInFirestore(picked.id, 'impressions').catch(() => {});
        return;
      }
    }
    const res = await api.serveAd(Math.floor(Math.random() * 3));
    setBannerAd(res.showAds ? res.ad : null);
  };

  const loadLocalFallback = async () => {
    try {
      const [meRes, toolsRes, histRes, adRes] = await Promise.all([
        api.getMe(),
        api.getTools(),
        api.getHistory(),
        api.serveAd(0),
      ]);
      setUser(meRes.user);
      setSettings(meRes.settings);
      setTools(toolsRes.tools);
      setHistory(histRes.history);
      setBannerAd(adRes.showAds ? adRes.ad : null);
    } catch {
      // ignore initial error
    }
  };

  useEffect(() => {
    api.getTools().then((res) => setTools(res.tools)).catch(() => {});

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const cfg = await loadAppConfigFromFirestore();
          setSettings(cfg.settings);
          const cloudUser = await ensureUserProfileInFirestore(fbUser, cfg.settings);
          const idToken = await fbUser.getIdToken();
          await api
            .syncFirebaseUser({
              idToken,
              name: cloudUser.name,
              plan: cloudUser.plan,
              adsRemoved: cloudUser.adsRemoved,
              dailyUsed: cloudUser.dailyUsed,
              bonusCredits: cloudUser.bonusCredits,
              favorites: cloudUser.favorites,
              referralCode: cloudUser.referralCode,
              referredCount: cloudUser.referredCount,
              settings: cloudUser.role === 'admin' ? cfg.settings : undefined,
            })
            .catch(() => {});

          setUser(cloudUser);
          const hist = await loadHistoryFromFirestore(fbUser.uid).catch(() => []);
          setHistory(hist);
          await refreshBannerAd(cloudUser, cfg.settings);
          return;
        } catch {
          // fall back cleanly to local session if Firestore unreachable
        }
      }
      await loadLocalFallback();
    });

    return () => unsub();
  }, []);

  const handleOpenTool = (tool: AITool, promptVal = '', outputVal = '') => {
    if (tool.id === 'ai-chat') {
      setActiveTool(null);
      setActiveNav('chat');
      return;
    }
    if (tool.id === 'ai-pdf-docs') {
      setActiveTool(null);
      setActiveNav('documents');
      return;
    }
    setPrefillPrompt(promptVal);
    setPrefillOutput(outputVal);
    setActiveTool(tool);
  };

  const handleToggleFavorite = async (toolId: string) => {
    if (!user) return;
    const isAlready = user.favorites.includes(toolId);
    const nextFavs = isAlready
      ? user.favorites.filter((id) => id !== toolId)
      : [...user.favorites, toolId];
    setUser({ ...user, favorites: nextFavs });

    const fbUser = auth.currentUser;
    if (fbUser && fbUser.uid === user.id) {
      await updateFavoritesInFirestore(fbUser.uid, nextFavs).catch(() => {});
    }
    await api.toggleFavorite(toolId).catch(() => {});
  };

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tools.filter((t) => {
      const matchesCat = selectedCategory === 'All' || t.category === selectedCategory;
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [tools, selectedCategory, searchQuery]);

  const popularTools = useMemo(() => filteredTools.slice(0, 12), [filteredTools]);

  const favoriteTools = useMemo(
    () => tools.filter((t) => user?.favorites.includes(t.id)),
    [tools, user?.favorites],
  );

  const openPricing = (plan: Exclude<PlanTier, 'free'> = 'ad_free') => {
    setPricingInitialPlan(plan);
    setPricingOpen(true);
  };

  const openRewardedAd = async () => {
    if (auth.currentUser) {
      const fsAds = await loadActiveAdsFromFirestore().catch(() => []);
      if (fsAds.length > 0) {
        const picked = fsAds[Math.floor(Math.random() * fsAds.length)];
        setBannerAd(picked);
        incrementAdMetricInFirestore(picked.id, 'impressions').catch(() => {});
      }
    } else {
      const adRes = await api.serveAd(1).catch(() => ({ ad: bannerAd }));
      if (adRes.ad) setBannerAd(adRes.ad);
    }
    setAdModalMode('rewarded');
    setAdModalOpen(true);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0A0D18] text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 mx-auto rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
          <p className="text-sm text-slate-400">Loading AI Tool Hub...</p>
        </div>
      </div>
    );
  }

  const totalAllowedToday = user.dailyLimit + user.bonusCredits;
  const usageRatio =
    user.plan === 'pro'
      ? 1
      : Math.min(1, totalAllowedToday > 0 ? user.dailyUsed / totalAllowedToday : 0);
  const ringCircumference = 2 * Math.PI * 42;
  const ringOffset = ringCircumference * (1 - usageRatio);

  const navItems: Array<{
    id: ActiveNav;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tools', label: 'All Tools', icon: LayoutGrid },
    { id: 'chat', label: 'AI Chat', icon: MessageSquareText, badge: 'New' },
    { id: 'favorites', label: 'Favorites', icon: Star },
    { id: 'history', label: 'History', icon: HistoryIcon },
    { id: 'documents', label: 'Documents (PDF)', icon: FileText },
    { id: 'dashboard', label: user.role === 'admin' ? 'Admin Control' : 'Account & Billing', icon: LayoutDashboard },
  ];

  const handleNavSelect = (navId: ActiveNav) => {
    setActiveNav(navId);
    setActiveTool(null);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080B14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B0E1B]/90 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleNavSelect('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <img
              src="/icon.svg"
              alt="AI Tool Hub logo"
              className="w-8 h-8 rounded-lg shadow-sm"
            />
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                AI Tool Hub
              </span>
              <span className="font-signature text-lg font-bold somu-wordmark tracking-wide">
                by Somu
              </span>
            </div>
          </button>
        </div>

        {/* Search Bar */}
        <div className="hidden md:flex flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (activeTool) setActiveTool(null);
              if (activeNav !== 'home' && activeNav !== 'tools') {
                setActiveNav('tools');
              }
            }}
            placeholder="Search any AI tool..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#121629] pl-10 pr-14 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
            Ctrl /
          </kbd>
        </div>

        {/* Right Header Actions */}
        <div className="flex items-center gap-3 shrink-0">
          <nav className="hidden xl:flex items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-300 mr-1">
            <button
              type="button"
              onClick={() => handleNavSelect('tools')}
              className="hover:text-violet-500 transition-colors whitespace-nowrap shrink-0"
            >
              Tools
            </button>
            <button
              type="button"
              onClick={() => openPricing('ad_free')}
              className="hover:text-violet-500 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => handleNavSelect('dashboard')}
              className="hover:text-violet-500 transition-colors whitespace-nowrap shrink-0"
            >
              Play Store
            </button>
          </nav>

          <PWAInstallButton onOpenPlayStoreGuide={() => handleNavSelect('dashboard')} />

          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121629] text-slate-600 dark:text-slate-300 hover:border-violet-500/50 transition-colors"
            aria-label="Toggle light and dark theme"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121629] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-violet-500/50 transition-colors whitespace-nowrap shrink-0"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="hidden sm:inline max-w-[90px] truncate">{user.name}</span>
          </button>
        </div>
      </header>

      {/* Main App Shell */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {/* Left Navigation Sidebar (Desktop) */}
        <aside className="hidden lg:flex w-[248px] shrink-0 flex-col justify-between border-r border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-[#0B0E1B]/80 p-4 gap-5">
          <div className="space-y-5">
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id && !activeTool;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavSelect(item.id)}
                    className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-violet-600/20 to-indigo-600/15 text-violet-700 dark:text-white border border-violet-500/30'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-3 whitespace-nowrap">
                      <Icon className={`w-4 h-4 ${active ? 'text-violet-500' : ''}`} />
                      {item.label}
                    </span>
                    {item.badge && (
                      <span className="text-[11px] font-semibold text-violet-500 dark:text-violet-400">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Upgrade to Pro / Ad-Free Card */}
            <div className="rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 p-4 text-white shadow-lg shadow-violet-700/20">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  {user.adsRemoved ? 'Ad-Free Active' : 'Upgrade to Pro'}
                </h3>
                <Crown className="w-4 h-4 text-amber-300" />
              </div>
              <ul className="mt-3 space-y-1.5 text-xs text-violet-100">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>Unlimited Usage</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>Faster Generations</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>No Ads</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>Priority Support</span>
                </li>
              </ul>
              <button
                type="button"
                onClick={() => openPricing(user.adsRemoved ? 'pro' : 'ad_free')}
                className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-indigo-700 hover:bg-slate-100 transition-colors"
              >
                <Crown className="w-3.5 h-3.5" />
                {user.plan === 'pro' ? 'Manage Pro' : user.adsRemoved ? 'Go Pro Unlimited' : 'Upgrade Now'}
              </button>
            </div>

            {/* Write 10x Faster Promo Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4 flex items-center justify-between gap-2">
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Write 10x Faster
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  With our AI Writing Assistant
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const writer = tools.find((t) => t.id === 'ai-text-generator');
                    if (writer) handleOpenTool(writer);
                  }}
                  className="mt-1 inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  Try Now
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <HeroRobotMascot className="w-14 h-14 shrink-0" />
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#0B0E1B] p-4 flex flex-col justify-between overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                      AI Tool Hub
                    </span>
                    <span className="font-signature text-lg font-bold somu-wordmark">
                      by Somu
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1.5 text-slate-400"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavSelect(item.id)}
                        className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                          activeNav === item.id && !activeTool
                            ? 'bg-violet-600/20 text-violet-600 dark:text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openPricing('ad_free');
                  }}
                  className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-xs font-bold text-white"
                >
                  {user.adsRemoved ? 'Manage Pro Plan' : 'Pay to Remove Ads'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Center Main Content + Right Rail */}
        <main className="flex-1 min-w-0 p-4 lg:p-6 pb-24 lg:pb-8">
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_296px] gap-6 items-start">
            {/* Primary Center Viewport */}
            <div className="min-w-0 space-y-6">
              {/* Mobile Search */}
              <div className="md:hidden relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (activeTool) setActiveTool(null);
                  }}
                  placeholder="Search any AI tool..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121629] pl-10 pr-4 py-2.5 text-sm"
                />
              </div>

              {activeTool ? (
                <ToolWorkspace
                  tool={activeTool}
                  isFavorite={user.favorites.includes(activeTool.id)}
                  initialPrompt={prefillPrompt}
                  initialOutput={prefillOutput}
                  user={user}
                  onBack={() => setActiveTool(null)}
                  onToggleFavorite={handleToggleFavorite}
                  onResultSuccess={async (nextUser, historyItem, shouldShowInterstitial) => {
                    setUser(nextUser);
                    const fbUser = auth.currentUser;
                    if (fbUser && fbUser.uid === nextUser.id) {
                      const saved = await saveHistoryToFirestore(fbUser.uid, {
                        userId: fbUser.uid,
                        toolId: historyItem.toolId,
                        toolTitle: historyItem.toolTitle,
                        prompt: historyItem.prompt,
                        output: historyItem.output,
                      }).catch(() => historyItem);
                      setHistory((prev) => [saved, ...prev]);
                      await updateUserUsageInFirestore(
                        fbUser.uid,
                        nextUser.dailyUsed,
                        nextUser.bonusCredits,
                      ).catch(() => {});
                    } else {
                      setHistory((prev) => [historyItem, ...prev]);
                    }
                    if (shouldShowInterstitial && !nextUser.adsRemoved) {
                      await refreshBannerAd(nextUser, settings);
                      setAdModalMode('interstitial');
                      setAdModalOpen(true);
                    }
                  }}
                  onRequireCredits={() => openPricing('ad_free')}
                  onWatchRewardedAd={openRewardedAd}
                />
              ) : activeNav === 'chat' ? (
                <ChatWorkspace
                  user={user}
                  onUserUpdated={setUser}
                  onHistoryAdded={(h) => setHistory((prev) => [h, ...prev])}
                  onWatchRewardedAd={openRewardedAd}
                  onRequireUpgrade={() => openPricing('ad_free')}
                />
              ) : activeNav === 'documents' ? (
                <DocumentsWorkspace
                  user={user}
                  onUserUpdated={setUser}
                  onHistoryAdded={(h) => setHistory((prev) => [h, ...prev])}
                  onRequireUpgrade={() => openPricing('ad_free')}
                />
              ) : activeNav === 'dashboard' ? (
                <DashboardPlayStore
                  user={user}
                  onUserUpdated={(next) => {
                    setUser(next);
                    refreshBannerAd(next, settings);
                  }}
                  onSettingsUpdated={(nextSettings) => {
                    setSettings(nextSettings);
                    if (!nextSettings.globalAdsEnabled) {
                      setBannerAd(null);
                    } else {
                      refreshBannerAd(user, nextSettings);
                    }
                  }}
                  onOpenUpgrade={() => openPricing('ad_free')}
                />
              ) : activeNav === 'history' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                        Generation History
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Click any item to reopen it inside its AI tool.
                      </p>
                    </div>
                  </div>
                  {history.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-8 text-center text-sm text-slate-500">
                      No generations yet. Pick any AI tool to get started.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {history.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4 flex items-start justify-between gap-4 hover:border-violet-500/40 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const tool = tools.find((t) => t.id === item.toolId);
                              if (tool) {
                                handleOpenTool(tool, item.prompt, item.output);
                              }
                            }}
                            className="text-left flex-1 min-w-0"
                          >
                            <p className="text-xs font-semibold text-violet-500">
                              {item.toolTitle} · {formatRelativeTime(item.createdAt)}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.prompt}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {item.output}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const fbUser = auth.currentUser;
                              if (fbUser && fbUser.uid === user.id) {
                                await deleteHistoryFromFirestore(fbUser.uid, item.id).catch(() => {});
                              }
                              await api.deleteHistory(item.id).catch(() => {});
                              setHistory((prev) => prev.filter((h) => h.id !== item.id));
                            }}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                            aria-label="Delete history item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : activeNav === 'favorites' ? (
                <div className="space-y-4">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">Favorite Tools</h1>
                  {favoriteTools.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-8 text-center text-sm text-slate-500">
                      Star any AI tool to pin it here for quick one-tap access.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {favoriteTools.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          tool={tool}
                          isFav
                          onOpen={() => handleOpenTool(tool)}
                          onToggleFav={() => handleToggleFavorite(tool.id)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* HOME / ALL TOOLS VIEW */}
                  {activeNav === 'home' && !searchQuery && (
                    <section className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-[#19163A] via-[#271C59] to-[#11152B] p-6 sm:p-8 text-white shadow-xl">
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-6 items-center">
                        <div className="space-y-4 max-w-xl">
                          <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-violet-300 uppercase">
                            <Crown className="w-3.5 h-3.5 text-amber-400" />
                            <span>AI TOOL HUB</span>
                            <span className="text-slate-500">·</span>
                            <span className="font-unique tracking-widest somu-wordmark">
                              SOMU EDITION
                            </span>
                          </p>
                          <h1
                            className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.12]"
                            style={{ textWrap: 'balance' }}
                          >
                            All Powerful <span className="text-sky-300">AI Tools</span>{' '}
                            <span className="text-violet-300">Under One Roof</span>
                          </h1>
                          <p className="text-sm text-slate-300 leading-relaxed">
                            Your everyday AI companion for writing, learning, coding, PDF documents,
                            and productivity — free with ads or upgrade anytime for an ad-free
                            experience.
                          </p>
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => handleNavSelect('tools')}
                              className="rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 hover:from-violet-400 hover:to-indigo-400 transition-all whitespace-nowrap"
                            >
                              Explore Tools
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNavSelect('chat')}
                              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
                            >
                              AI Chat
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="hidden md:flex items-center justify-center">
                          <HeroRobotMascot className="w-48 h-48 lg:w-56 lg:h-56 drop-shadow-2xl" />
                        </div>
                      </div>

                      {/* 4-column Highlights Strip */}
                      <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-[#0D1021]/75 border border-white/10 p-3.5">
                        {[
                          { label: 'AI Tools Ready', value: `${tools.length || 14}+` },
                          { label: 'Streaming Chat & PDF', value: 'Live AI' },
                          { label: 'Ad-Supported or Paid', value: user.adsRemoved ? 'Ad-Free' : 'Flexible' },
                          { label: 'Play Store TWA', value: 'Android PWA' },
                        ].map((stat) => (
                          <div key={stat.label} className="px-2 py-1">
                            <p className="text-base font-bold text-white tabular-nums">{stat.value}</p>
                            <p className="text-[11px] text-slate-400">{stat.label}</p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Popular AI Tools Grid */}
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                        <Flame className="w-4 h-4 text-orange-500" />
                        {activeNav === 'tools' ? 'All AI Tools' : 'Popular AI Tools'}
                      </h2>
                      {activeNav === 'home' && (
                        <button
                          type="button"
                          onClick={() => handleNavSelect('tools')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-500/50 transition-colors whitespace-nowrap"
                        >
                          View All Tools
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {popularTools.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-8 text-center text-sm text-slate-500">
                        No tools match &ldquo;{searchQuery}&rdquo;. Clear search or choose All categories.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {(activeNav === 'tools' ? filteredTools : popularTools).map((tool) => (
                          <ToolCard
                            key={tool.id}
                            tool={tool}
                            isFav={user.favorites.includes(tool.id)}
                            onOpen={() => handleOpenTool(tool)}
                            onToggleFav={() => handleToggleFavorite(tool.id)}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Browse Tools by Category */}
                  <section className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#101425] p-4 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Browse Tools by Category
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {CATEGORIES.map((cat) => {
                        const active = selectedCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-violet-600 text-white shadow-sm'
                                : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#151A2E] text-slate-600 dark:text-slate-300 hover:border-violet-500/40'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {/* Sponsored Ad Banner — Automatically disappears when user pays to remove ads! */}
              {!user.adsRemoved && bannerAd && (
                <section
                  aria-label="Sponsored advertisement"
                  className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-[#12172D] via-[#1B2242] to-[#12172D] p-4 sm:p-5 text-white shadow-lg"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div
                        className="h-12 px-3.5 rounded-xl flex items-center justify-center font-display text-xs font-extrabold tracking-wider shrink-0"
                        style={{
                          backgroundColor: `${bannerAd.accentHex}26`,
                          border: `1px solid ${bannerAd.accentHex}55`,
                          color: bannerAd.accentHex,
                        }}
                      >
                        {bannerAd.sponsor}
                      </div>
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          {bannerAd.badgeText}
                        </p>
                        <h4 className="text-sm sm:text-base font-bold text-white leading-snug">
                          {bannerAd.headline}
                        </h4>
                        <p className="text-xs text-slate-300 mt-0.5">{bannerAd.subtext}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                      <a
                        href={bannerAd.targetUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          api.clickAd(bannerAd.id).catch(() => {});
                          incrementAdMetricInFirestore(bannerAd.id, 'clicks').catch(() => {});
                        }}
                        className="rounded-xl bg-orange-500 hover:bg-orange-400 px-4 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap"
                      >
                        {bannerAd.ctaText}
                      </a>
                      <button
                        type="button"
                        onClick={() => openPricing('ad_free')}
                        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 px-3 py-2 text-[11px] font-semibold text-slate-200 transition-colors whitespace-nowrap"
                        title="Pay to remove all ads"
                      >
                        <Ban className="w-3 h-3 text-violet-300" />
                        Remove Ads
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>

            {/* Right Sidebar Rail */}
            <aside className="space-y-5">
              {/* Daily Free Usage Ring */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#111528] p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {user.plan === 'pro' ? 'Pro Unlimited Usage' : 'Daily Free Usage'}
                  </h3>
                  {user.adsRemoved && (
                    <span className="text-[11px] font-semibold text-emerald-500">Ad-Free</span>
                  )}
                </div>

                <div className="mt-4 flex flex-col items-center">
                  <div className="relative w-28 h-28 flex items-center justify-center">
                    <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="8"
                        className="text-slate-200 dark:text-slate-800"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        stroke="url(#usageRingGrad)"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        className="transition-all duration-300"
                      />
                      <defs>
                        <linearGradient id="usageRingGrad" x1="0" y1="0" x2="100" y2="100">
                          <stop offset="0%" stopColor="#38BDF8" />
                          <stop offset="100%" stopColor="#8B5CF6" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {user.plan === 'pro' ? '∞' : `${user.dailyUsed} / ${totalAllowedToday}`}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Used</span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Resets in {resetTimer}
                  </p>

                  {user.plan !== 'pro' ? (
                    <div className="mt-3 w-full space-y-2">
                      <button
                        type="button"
                        onClick={() => openPricing(user.adsRemoved ? 'pro' : 'ad_free')}
                        className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2.5 text-xs font-bold text-white shadow-md shadow-violet-600/20 hover:from-violet-500 hover:to-indigo-500 transition-all"
                      >
                        {user.adsRemoved ? 'Upgrade for Unlimited' : 'Remove Ads / Upgrade'}
                      </button>
                      {!user.adsRemoved && (
                        <button
                          type="button"
                          onClick={openRewardedAd}
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500/50 transition-colors"
                        >
                          Watch Ad for +3 Bonus Credits
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 w-full rounded-xl bg-emerald-500/10 border border-emerald-500/30 py-2 text-center text-xs font-semibold text-emerald-500">
                      Unlimited &amp; Ad-Free Active
                    </div>
                  )}
                </div>
              </div>

              {/* Recent History */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#111528] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent History</h3>
                  <button
                    type="button"
                    onClick={() => handleNavSelect('history')}
                    className="text-xs font-semibold text-violet-500 hover:underline"
                  >
                    View All
                  </button>
                </div>

                <div className="space-y-2.5">
                  {history.slice(0, 5).map((item) => {
                    const matchedTool = tools.find((t) => t.id === item.toolId);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (matchedTool) handleOpenTool(matchedTool, item.prompt, item.output);
                        }}
                        className="w-full flex items-start gap-3 text-left rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        {matchedTool ? (
                          <ToolIconBadge
                            iconName={matchedTool.iconName}
                            accentColor={matchedTool.accentColor}
                            size="sm"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {item.prompt}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatRelativeTime(item.createdAt)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Invite & Earn */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#111528] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Invite &amp; Earn
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Share your code <strong className="font-mono text-violet-400">{user.referralCode}</strong> for +5 bonus credits.
                    </p>
                  </div>
                  <GiftBoxGraphic className="w-16 h-16 shrink-0" />
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const link = `${window.location.origin}/?ref=${user.referralCode}`;
                    await navigator.clipboard.writeText(link);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 1800);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 py-2 text-xs font-semibold text-white transition-colors"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedInvite ? 'Invite Link Copied!' : 'Invite Now'}
                </button>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!referralInput.trim()) return;
                    try {
                      const res = await api.redeemReferral(referralInput);
                      const fbUser = auth.currentUser;
                      if (fbUser && fbUser.uid === res.user.id) {
                        await updateUserUsageInFirestore(
                          fbUser.uid,
                          res.user.dailyUsed,
                          res.user.bonusCredits,
                        ).catch(() => {});
                      }
                      setUser(res.user);
                      setReferralMsg(res.message);
                      setReferralInput('');
                    } catch (err) {
                      setReferralMsg(err instanceof Error ? err.message : 'Invalid code.');
                    }
                  }}
                  className="flex gap-1.5 pt-1"
                >
                  <input
                    type="text"
                    value={referralInput}
                    onChange={(e) => setReferralInput(e.target.value)}
                    placeholder="Redeem code..."
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:border-violet-500"
                  >
                    Apply
                  </button>
                </form>
                {referralMsg && (
                  <p className="text-[11px] text-violet-400">{referralMsg}</p>
                )}
              </div>
            </aside>
          </div>

          {/* Quiet Footer with Unique Somu Signature */}
          <footer className="mt-10 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <span>© {new Date().getFullYear()} AI Tool Hub · Crafted by</span>
              <span className="relative inline-flex flex-col items-center leading-none px-1">
                <span className="font-signature text-2xl font-bold tracking-wide somu-wordmark">
                  Somu
                </span>
                <svg
                  className="w-12 h-2 -mt-0.5 text-violet-400"
                  viewBox="0 0 64 10"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 7C18 2 42 2 62 6"
                    stroke="url(#somuStroke)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <defs>
                    <linearGradient id="somuStroke" x1="2" y1="5" x2="62" y2="5" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#38BDF8" />
                      <stop offset="0.5" stopColor="#A78BFA" />
                      <stop offset="1" stopColor="#F472B6" />
                    </linearGradient>
                  </defs>
                </svg>
              </span>
            </div>
            <div className="flex items-center gap-5">
              <button type="button" onClick={() => handleNavSelect('tools')} className="hover:text-violet-400">
                Tools
              </button>
              <button type="button" onClick={() => openPricing('ad_free')} className="hover:text-violet-400">
                Remove Ads
              </button>
              <button type="button" onClick={() => handleNavSelect('dashboard')} className="hover:text-violet-400">
                Play Store Setup
              </button>
              <button type="button" onClick={() => setFeedbackOpen(true)} className="hover:text-violet-400">
                Contact Us
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Thumb Zone, compact 56px height) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0E1B]/95 backdrop-blur-md grid grid-cols-5 items-center">
        {[
          { id: 'home' as const, label: 'Home', icon: Home },
          { id: 'tools' as const, label: 'Tools', icon: LayoutGrid },
          { id: 'chat' as const, label: 'Chat', icon: MessageSquareText },
          { id: 'documents' as const, label: 'PDF', icon: FileText },
          { id: 'dashboard' as const, label: 'Console', icon: LayoutDashboard },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeNav === tab.id && !activeTool;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNavSelect(tab.id)}
              className={`flex flex-col items-center justify-center h-full ${
                active ? 'text-violet-500' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop Floating Action Buttons (Feedback + Quick Chat) */}
      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        className="hidden lg:inline-flex fixed bottom-5 left-5 z-30 items-center gap-2 rounded-full bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/30 transition-all"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        Feedback
      </button>

      <button
        type="button"
        onClick={() => handleNavSelect('chat')}
        className="hidden lg:inline-flex fixed bottom-5 right-5 z-30 h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/30 hover:scale-105 transition-transform"
        aria-label="Open AI Chat"
      >
        <Sparkles className="w-5 h-5" />
      </button>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-5 z-50 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      <OfflineIndicator />

      {/* Modals */}
      <PricingCheckoutModal
        open={pricingOpen}
        initialPlan={pricingInitialPlan}
        user={user}
        settings={settings}
        onClose={() => setPricingOpen(false)}
        onUpgraded={(nextUser) => {
          setUser(nextUser);
          setBannerAd(null);
          showToast('Upgrade confirmed! All ads have been removed.');
        }}
      />

      <AdInterstitialModal
        open={adModalOpen}
        mode={adModalMode}
        ad={bannerAd}
        onClose={() => setAdModalOpen(false)}
        onRewardClaimed={(nextUser) => {
          setUser(nextUser);
          showToast('+3 Bonus AI credits added to your account!');
        }}
        onRemoveAdsClick={() => openPricing('ad_free')}
      />

      <AuthModal
        open={authOpen}
        user={user}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(nextUser) => {
          setUser(nextUser);
          refreshBannerAd(nextUser);
          api.getHistory().then((res) => setHistory(res.history)).catch(() => {});
          showToast(`Signed in as ${nextUser.name}`);
        }}
      />

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}

const ToolCard: React.FC<{
  tool: AITool;
  isFav: boolean;
  onOpen: () => void;
  onToggleFav: () => void;
}> = ({ tool, isFav, onOpen, onToggleFav }) => (
  <div className="group relative rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#111528] p-4 hover:border-violet-500/50 transition-all hover:-translate-y-0.5">
    <button
      type="button"
      onClick={onOpen}
      className="w-full flex items-center gap-3.5 text-left pr-6"
    >
      <ToolIconBadge iconName={tool.iconName} accentColor={tool.accentColor} size="md" />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{tool.title}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
          {tool.description}
        </p>
      </div>
    </button>
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleFav();
      }}
      className={`absolute top-3 right-3 p-1.5 rounded-lg transition-opacity ${
        isFav
          ? 'opacity-100 text-amber-400'
          : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-amber-400'
      }`}
      aria-label={`Favorite ${tool.title}`}
    >
      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
    </button>
  </div>
);
