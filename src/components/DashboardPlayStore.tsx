import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Crown,
  ExternalLink,
  FolderArchive,
  Megaphone,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { auth } from '../firebase';
import {
  adminCreateAdInFirestore,
  adminDeleteAdInFirestore,
  adminSaveConfigInFirestore,
  adminToggleAdInFirestore,
  adminUpdateUserInFirestore,
  loadAccountSummaryFromFirestore,
  loadAdminOverviewFromFirestore,
  loadAppConfigFromFirestore,
  signInWithGooglePopup,
  signOutFirebase,
} from '../services/firestoreSync';
import {
  AccountSummary,
  AdminOverview,
  AppSettings,
  PlanTier,
  PlayStoreConfig,
  PublicUser,
} from '../types';

export const DashboardPlayStore: React.FC<{
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onSettingsUpdated: (settings: AppSettings) => void;
  onOpenUpgrade: () => void;
}> = ({ user, onUserUpdated, onSettingsUpdated, onOpenUpgrade }) => {
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [adminTab, setAdminTab] = useState<'users' | 'ads' | 'pricing' | 'apk'>('users');
  const [playConfig, setPlayConfig] = useState<PlayStoreConfig | null>(null);
  const [settingsForm, setSettingsForm] = useState<AppSettings | null>(null);

  // New Ad form
  const [newAdSponsor, setNewAdSponsor] = useState('');
  const [newAdHeadline, setNewAdHeadline] = useState('');
  const [newAdSubtext, setNewAdSubtext] = useState('');
  const [newAdCta, setNewAdCta] = useState('Try Now');
  const [newAdUrl, setNewAdUrl] = useState('https://');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const isCloudAdmin = Boolean(
    auth.currentUser && auth.currentUser.uid === user.id && user.role === 'admin',
  );
  const isCloudUser = Boolean(auth.currentUser && auth.currentUser.uid === user.id);

  const loadData = async () => {
    try {
      if (isCloudUser) {
        const cfg = await loadAppConfigFromFirestore();
        const sum = await loadAccountSummaryFromFirestore(user.id, cfg.playStore.packageName);
        setSummary(sum);
        if (user.role === 'admin') {
          const adm = await loadAdminOverviewFromFirestore();
          setOverview(adm);
          setPlayConfig(adm.playStore);
          setSettingsForm(adm.settings);
        }
        return;
      }

      const sumRes = await api.getAccountSummary();
      setSummary(sumRes.summary);
      if (user.role === 'admin') {
        const admRes = await api.getAdminOverview();
        setOverview(admRes.overview);
        setPlayConfig(admRes.overview.playStore);
        setSettingsForm(admRes.overview.settings);
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user.id, user.role, user.plan, user.dailyUsed, user.bonusCredits]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.run.app';
  const bubblewrapCmd = `npx @bubblewrap/cli init --manifest="${origin}/manifest.webmanifest"\nnpx @bubblewrap/cli build`;

  // Regular user view (no admin privileges)
  if (user.role !== 'admin') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              My Account &amp; Billing
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Your usage, payment receipts, and Android app info.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!isCloudUser && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await signInWithGooglePopup();
                  } catch (err) {
                    showNotice(err instanceof Error ? err.message : 'Google Sign-In cancelled');
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
              >
                <Cloud className="w-3.5 h-3.5" />
                Sign In with Google (Cloud Sync)
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                if (auth.currentUser) await signOutFirebase().catch(() => {});
                const adminUser = await api.switchToAdmin();
                onUserUpdated(adminUser);
                showNotice('Switched to Admin Preview mode');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" />
              Admin Control Panel (Preview)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Active Plan</p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {user.plan === 'pro' ? 'Pro Unlimited' : user.plan === 'ad_free' ? 'Ad-Free Pass' : 'Free (Ad-Supported)'}
            </p>
            {!user.adsRemoved && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="mt-2 text-xs font-semibold text-violet-500 hover:underline"
              >
                Pay to Remove Ads →
              </button>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">My Generations</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary?.userGenerations ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">PDFs Analyzed</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary?.userDocuments ?? 0}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Payment Receipts</h2>
          {!summary?.recentOrders.length ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No paid orders yet. Upgrade anytime to remove ads.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.recentOrders.map((ord) => (
                <div key={ord.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {ord.plan === 'pro' ? 'Pro Unlimited' : 'Ad-Free Pass'} ({ord.billingCycle})
                    </p>
                    <p className="text-slate-500 font-mono">{ord.id}</p>
                  </div>
                  <span className="font-bold text-emerald-500 tabular-nums">
                    ₹{ord.amountInr} · Paid
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ================= ADMIN CONTROL CENTER =================
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-500">
              <Shield className="w-3 h-3" />
              ADMIN MODE
            </span>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Owner Control Panel &amp; APK Export
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Full control over users, ad campaigns, pricing, revenue, and Android APK / Play Store builds.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isCloudAdmin ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  await signInWithGooglePopup();
                } catch (err) {
                  showNotice(err instanceof Error ? err.message : 'Google Sign-In cancelled');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Cloud className="w-3.5 h-3.5" />
              Connect Google Cloud Admin
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-[11px] font-semibold text-emerald-500">
              <Cloud className="w-3.5 h-3.5" />
              Firestore Cloud Live
            </span>
          )}
          <button
            type="button"
            onClick={async () => {
              if (auth.currentUser) await signOutFirebase().catch(() => {});
              const demo = await api.switchToDemo();
              onUserUpdated(demo);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121629] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500/50"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
            Preview as Free User
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-500">
          {notice}
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Registered Users</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {overview?.totalUsers ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {overview?.totalGenerations ?? 0} AI runs total
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Global Ad Status</p>
          <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
            {settingsForm?.globalAdsEnabled ? 'Ads Running' : 'All Ads Paused'}
          </p>
          <p className="mt-1 text-xs text-amber-500 tabular-nums">
            {overview?.totalAdImpressions ?? 0} views · {overview?.totalAdClicks ?? 0} clicks
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Est. Ad Revenue</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            ₹{overview?.estimatedAdRevenueInr ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">From free-tier impressions</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Paid Upgrade Revenue</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-500 tabular-nums">
            ₹{overview?.totalSubscriptionRevenueInr ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {overview?.orders.length ?? 0} paid orders
          </p>
        </div>
      </div>

      {/* Admin Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'users' as const, label: 'Users & Plans', icon: Users },
          { id: 'ads' as const, label: 'Ads Manager', icon: Megaphone },
          { id: 'pricing' as const, label: 'Pricing & Limits', icon: Settings },
          { id: 'apk' as const, label: 'APK & Play Store', icon: Smartphone },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = adminTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-violet-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] text-slate-600 dark:text-slate-300 hover:border-violet-500/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: USERS & PLANS */}
      {adminTab === 'users' && overview && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
              Manage Users, Plans &amp; Ad Access
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 pr-3">User</th>
                    <th className="py-2.5 pr-3">Role</th>
                    <th className="py-2.5 pr-3">Plan</th>
                    <th className="py-2.5 pr-3">Usage Today</th>
                    <th className="py-2.5 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {overview.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{u.name}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 pr-3 uppercase font-mono text-[11px] text-violet-500">
                        {u.role}
                      </td>
                      <td className="py-3 pr-3">
                        <select
                          value={u.plan}
                          onChange={async (e) => {
                            const nextPlan = e.target.value as PlanTier;
                            if (isCloudAdmin) {
                              await adminUpdateUserInFirestore(u.id, {
                                plan: nextPlan,
                                adsRemoved: nextPlan !== 'free',
                              });
                              if (u.id === user.id && settingsForm) {
                                const limit =
                                  nextPlan === 'pro'
                                    ? 999999
                                    : nextPlan === 'ad_free'
                                      ? settingsForm.adFreeDailyLimit
                                      : settingsForm.freeDailyLimit;
                                onUserUpdated({
                                  ...user,
                                  plan: nextPlan,
                                  adsRemoved: nextPlan !== 'free',
                                  dailyLimit: limit,
                                  remainingToday:
                                    nextPlan === 'pro'
                                      ? 999999
                                      : Math.max(0, limit + user.bonusCredits - user.dailyUsed),
                                });
                              }
                            } else {
                              const res = await api.adminUpdateUser(u.id, {
                                plan: nextPlan,
                                adsRemoved: nextPlan !== 'free',
                              });
                              if (res.user.id === user.id) onUserUpdated(res.user);
                            }
                            await loadData();
                            showNotice(`Updated ${u.name} to ${nextPlan}`);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1E] px-2.5 py-1 text-xs"
                        >
                          <option value="free">Free (With Ads)</option>
                          <option value="ad_free">Ad-Free Pass</option>
                          <option value="pro">Pro Unlimited</option>
                        </select>
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {u.dailyUsed} / {u.plan === 'pro' ? '∞' : u.dailyLimit + u.bonusCredits}
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={async () => {
                            if (isCloudAdmin) {
                              await adminUpdateUserInFirestore(u.id, {
                                addBonusCredits: 10,
                                currentBonus: u.bonusCredits,
                              });
                              if (u.id === user.id) {
                                onUserUpdated({
                                  ...user,
                                  bonusCredits: user.bonusCredits + 10,
                                  remainingToday:
                                    user.plan === 'pro'
                                      ? 999999
                                      : user.remainingToday + 10,
                                });
                              }
                            } else {
                              const res = await api.adminUpdateUser(u.id, { addBonusCredits: 10 });
                              if (res.user.id === user.id) onUserUpdated(res.user);
                            }
                            await loadData();
                            showNotice(`Added +10 credits to ${u.name}`);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:border-violet-500"
                        >
                          +10 Credits
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {overview.feedback.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                User Feedback Inbox
              </h2>
              <div className="space-y-2.5">
                {overview.feedback.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs"
                  >
                    <span className="font-semibold text-violet-500">{f.category}</span>
                    <p className="mt-1 text-slate-700 dark:text-slate-200">{f.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADS MANAGER */}
      {adminTab === 'ads' && overview && settingsForm && (
        <div className="space-y-5">
          {/* Global Master Switch */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5 flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Master Ad Switch (Free Users)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Turn all banner &amp; interstitial ads ON or OFF globally across the entire app.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const nextSettings: AppSettings = {
                  ...settingsForm,
                  globalAdsEnabled: !settingsForm.globalAdsEnabled,
                };
                if (isCloudAdmin && playConfig) {
                  await adminSaveConfigInFirestore(nextSettings, playConfig);
                }
                await api.adminUpdateSettings(nextSettings).catch(() => {});
                setSettingsForm(nextSettings);
                onSettingsUpdated(nextSettings);
                await loadData();
                showNotice(
                  nextSettings.globalAdsEnabled ? 'Global Ads Turned ON' : 'Global Ads Paused',
                );
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold text-white transition-colors ${
                settingsForm.globalAdsEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-slate-600 hover:bg-slate-500'
              }`}
            >
              {settingsForm.globalAdsEnabled ? 'Ads Enabled (Click to Pause)' : 'Ads Paused (Click to Enable)'}
            </button>
          </div>

          {/* Add New Ad Campaign */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAdSponsor.trim() || !newAdHeadline.trim()) return;
              if (isCloudAdmin) {
                await adminCreateAdInFirestore({
                  sponsor: newAdSponsor,
                  headline: newAdHeadline,
                  subtext: newAdSubtext,
                  ctaText: newAdCta,
                  targetUrl: newAdUrl,
                });
              } else {
                await api.adminCreateAd({
                  sponsor: newAdSponsor,
                  headline: newAdHeadline,
                  subtext: newAdSubtext,
                  ctaText: newAdCta,
                  targetUrl: newAdUrl,
                });
              }
              setNewAdSponsor('');
              setNewAdHeadline('');
              setNewAdSubtext('');
              await loadData();
              showNotice('New Ad Campaign Published');
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Create Sponsored Ad Banner
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Sponsor Brand (e.g. HOSTINGER)"
                value={newAdSponsor}
                onChange={(e) => setNewAdSponsor(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Ad Headline"
                value={newAdHeadline}
                onChange={(e) => setNewAdHeadline(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Short description"
                value={newAdSubtext}
                onChange={(e) => setNewAdSubtext(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="CTA Text"
                  value={newAdCta}
                  onChange={(e) => setNewAdCta(e.target.value)}
                  className="w-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  placeholder="https://sponsor-link.com"
                  value={newAdUrl}
                  onChange={(e) => setNewAdUrl(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Ad Campaign
            </button>
          </form>

          {/* Existing Campaigns */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              Active &amp; Paused Ad Campaigns
            </h3>
            <div className="space-y-2.5">
              {overview.adCampaigns.map((ad) => (
                <div
                  key={ad.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-4 flex-wrap"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {ad.sponsor} — {ad.headline}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {ad.impressions} views · {ad.clicks} clicks · Status:{' '}
                      <span className={ad.active ? 'text-emerald-500 font-semibold' : 'text-amber-500'}>
                        {ad.active ? 'Running' : 'Paused'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (isCloudAdmin) {
                          await adminToggleAdInFirestore(ad.id, !ad.active);
                        } else {
                          await api.adminToggleAd(ad.id);
                        }
                        await loadData();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {ad.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      {ad.active ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isCloudAdmin) {
                          await adminDeleteAdInFirestore(ad.id);
                        } else {
                          await api.adminDeleteAd(ad.id);
                        }
                        await loadData();
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-500/10"
                      aria-label="Delete ad"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRICING & LIMITS */}
      {adminTab === 'pricing' && settingsForm && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              if (isCloudAdmin && playConfig) {
                await adminSaveConfigInFirestore(settingsForm, playConfig);
              }
              const res = await api.adminUpdateSettings(settingsForm).catch(() => ({
                settings: settingsForm,
              }));
              setSettingsForm(res.settings);
              onSettingsUpdated(res.settings);
              showNotice('Pricing and daily limits updated live!');
            } finally {
              setSaving(false);
            }
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Control Prices &amp; Daily Free Limits
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Free Tier Daily Limit
              </label>
              <input
                type="number"
                min={1}
                value={settingsForm.freeDailyLimit}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, freeDailyLimit: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Ad-Free Pass Daily Limit
              </label>
              <input
                type="number"
                min={1}
                value={settingsForm.adFreeDailyLimit}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, adFreeDailyLimit: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Ad-Free Monthly Price (₹)
              </label>
              <input
                type="number"
                min={1}
                value={settingsForm.adFreeMonthlyInr}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, adFreeMonthlyInr: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Ad-Free Lifetime Price (₹)
              </label>
              <input
                type="number"
                min={1}
                value={settingsForm.adFreeLifetimeInr}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, adFreeLifetimeInr: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Pro Monthly Price (₹)
              </label>
              <input
                type="number"
                min={1}
                value={settingsForm.proMonthlyInr}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, proMonthlyInr: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Pro Lifetime Price (₹)
              </label>
              <input
                type="number"
                min={1}
                value={settingsForm.proLifetimeInr}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, proLifetimeInr: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Pricing & Limits'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: APK & PLAY STORE EXPORT */}
      {adminTab === 'apk' && playConfig && (
        <div className="space-y-5">
          {/* Where APK / AAB gets saved */}
          <div className="rounded-2xl border border-violet-500/30 bg-violet-600/10 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <FolderArchive className="w-5 h-5 text-violet-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Where Your APK / AAB File Is Saved When You Convert
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white dark:bg-[#0D1122] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <p className="font-bold text-slate-900 dark:text-white">
                  Method A: PWABuilder (Browser — Easiest)
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Go to <strong>pwabuilder.com</strong>, paste your live HTTPS app URL, and click{' '}
                  <strong>Package for Stores → Android</strong>.
                </p>
                <p className="font-mono text-[11px] text-violet-500">
                  Saved to: Your Computer/Phone → Downloads/AI-Tool-Hub-android.zip (contains both .apk &amp; .aab)
                </p>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#0D1122] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <p className="font-bold text-slate-900 dark:text-white">
                  Method B: Bubblewrap CLI (Command Line)
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Run the command below inside an empty folder (e.g. <code>C:\android-build\</code> or{' '}
                  <code>~/android-build/</code>).
                </p>
                <p className="font-mono text-[11px] text-emerald-500">
                  Saved right inside that folder: ./app-release-signed.apk &amp; ./app-release-bundle.aab
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                if (isCloudAdmin && settingsForm) {
                  await adminSaveConfigInFirestore(settingsForm, playConfig);
                }
                const res = await api.adminUpdatePlayStore(playConfig).catch(() => ({
                  playStore: playConfig,
                }));
                setPlayConfig(res.playStore);
                showNotice('Play Store TWA config saved!');
              } finally {
                setSaving(false);
              }
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Crown className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Play Store Package, SHA-256 &amp; AdMob Config
                </h2>
              </div>
              <a
                href="/.well-known/assetlinks.json"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-500 hover:underline"
              >
                Verify assetlinks.json
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Android Package Name
                </label>
                <input
                  type="text"
                  value={playConfig.packageName}
                  onChange={(e) => setPlayConfig({ ...playConfig, packageName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  App Signing SHA-256 Fingerprint
                </label>
                <input
                  type="text"
                  value={playConfig.sha256Fingerprint}
                  onChange={(e) =>
                    setPlayConfig({ ...playConfig, sha256Fingerprint: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  AdMob Banner Unit ID
                </label>
                <input
                  type="text"
                  value={playConfig.admobBannerId}
                  onChange={(e) =>
                    setPlayConfig({ ...playConfig, admobBannerId: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Play Billing Ad-Free SKU
                </label>
                <input
                  type="text"
                  value={playConfig.playBillingSkuAdFree}
                  onChange={(e) =>
                    setPlayConfig({ ...playConfig, playBillingSkuAdFree: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1E] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  Build APK &amp; Play Store .aab Command
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(bubblewrapCmd);
                    setCopiedCmd(true);
                    setTimeout(() => setCopiedCmd(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                >
                  {copiedCmd ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copiedCmd ? 'Copied' : 'Copy CLI'}
                </button>
              </div>
              <pre className="overflow-x-auto text-[11px] font-mono text-violet-600 dark:text-violet-300 whitespace-pre-wrap">
                {bubblewrapCmd}
              </pre>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Play Store Config'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
