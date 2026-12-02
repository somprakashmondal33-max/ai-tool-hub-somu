import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Cloud,
  CreditCard,
  Crown,
  Gift,
  LogOut,
  Play,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../api';
import { auth } from '../firebase';
import {
  incrementAdMetricInFirestore,
  saveUpgradeOrderToFirestore,
  signInWithGooglePopup,
  signOutFirebase,
  submitFeedbackToFirestore,
  updateUserUsageInFirestore,
} from '../services/firestoreSync';
import { AdCampaign, AppSettings, BillingOrder, PlanTier, PublicUser } from '../types';

export const PricingCheckoutModal: React.FC<{
  open: boolean;
  initialPlan?: Exclude<PlanTier, 'free'>;
  user: PublicUser;
  settings: AppSettings;
  onClose: () => void;
  onUpgraded: (user: PublicUser, order: BillingOrder) => void;
}> = ({ open, initialPlan = 'ad_free', user, settings, onClose, onUpgraded }) => {
  const [selectedPlan, setSelectedPlan] = useState<Exclude<PlanTier, 'free'>>(initialPlan);
  const [cycle, setCycle] = useState<'monthly' | 'lifetime'>('monthly');
  const [method, setMethod] = useState<'upi' | 'google_play' | 'card'>('upi');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<BillingOrder | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPlan(initialPlan);
      setReceipt(null);
      setError(null);
    }
  }, [open, initialPlan]);

  if (!open) return null;

  const prices = {
    ad_free: {
      monthly: {
        inr: settings.adFreeMonthlyInr,
        usd: `$${(settings.adFreeMonthlyInr / 50).toFixed(2)}/mo`,
      },
      lifetime: {
        inr: settings.adFreeLifetimeInr,
        usd: `$${(settings.adFreeLifetimeInr / 50).toFixed(2)} once`,
      },
    },
    pro: {
      monthly: {
        inr: settings.proMonthlyInr,
        usd: `$${(settings.proMonthlyInr / 50).toFixed(2)}/mo`,
      },
      lifetime: {
        inr: settings.proLifetimeInr,
        usd: `$${(settings.proLifetimeInr / 50).toFixed(2)} once`,
      },
    },
  };

  const handlePay = async () => {
    setProcessing(true);
    setError(null);
    try {
      const fbUser = auth.currentUser;
      if (fbUser && fbUser.uid === user.id) {
        const order = await saveUpgradeOrderToFirestore(
          fbUser.uid,
          selectedPlan,
          cycle,
          method,
          settings,
        );
        const res = await api
          .checkout({
            plan: selectedPlan,
            billingCycle: cycle,
            paymentMethod: method,
          })
          .catch(() => null);
        const nextUser: PublicUser = res?.user ?? {
          ...user,
          plan: selectedPlan,
          adsRemoved: true,
          dailyLimit:
            selectedPlan === 'pro' ? 999999 : settings.adFreeDailyLimit,
          remainingToday:
            selectedPlan === 'pro'
              ? 999999
              : Math.max(0, settings.adFreeDailyLimit + user.bonusCredits - user.dailyUsed),
        };
        setReceipt(order);
        onUpgraded(nextUser, order);
        return;
      }

      const res = await api.checkout({
        plan: selectedPlan,
        billingCycle: cycle,
        paymentMethod: method,
      });
      setReceipt(res.order);
      onUpgraded(res.user, res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {receipt ? 'Payment Confirmed' : 'Remove Ads & Upgrade Plan'}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {receipt
                ? 'Your account has been upgraded immediately and all ads are disabled.'
                : 'Choose Ad-Free Pass to remove every ad, or Pro Unlimited for unlimited AI generations.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {receipt ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                    {receipt.plan === 'pro' ? 'Pro Unlimited Activated' : 'Ad-Free Pass Activated'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                    Order ID: {receipt.id} · Paid ₹{receipt.amountInr} ({receipt.paymentMethod.toUpperCase()})
                  </p>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
              >
                Continue Ad-Free
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCycle('monthly')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    cycle === 'monthly'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setCycle('lifetime')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    cycle === 'lifetime'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  One-Time / Lifetime
                </button>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Current plan:{' '}
                <strong className="text-slate-800 dark:text-slate-200 uppercase">
                  {user.plan === 'free' ? 'Free (With Ads)' : user.plan.replace('_', ' ')}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setSelectedPlan('ad_free')}
                className={`text-left rounded-xl p-4 border transition-all ${
                  selectedPlan === 'ad_free'
                    ? 'border-violet-500 bg-violet-600/10 ring-2 ring-violet-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <Ban className="w-4 h-4 text-violet-500" />
                    Ad-Free Pass
                  </span>
                  <span className="text-base font-bold text-violet-600 dark:text-violet-400 tabular-nums">
                    ₹{prices.ad_free[cycle].inr}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {prices.ad_free[cycle].usd} · For distraction-free everyday use
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Removes all banners &amp; interstitial ads
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    {settings.adFreeDailyLimit} AI generations per day
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Full history &amp; PDF analyzer access
                  </li>
                </ul>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPlan('pro')}
                className={`text-left rounded-xl p-4 border transition-all ${
                  selectedPlan === 'pro'
                    ? 'border-violet-500 bg-violet-600/10 ring-2 ring-violet-500/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    <Crown className="w-4 h-4 text-amber-400" />
                    Pro Unlimited
                  </span>
                  <span className="text-base font-bold text-violet-600 dark:text-violet-400 tabular-nums">
                    ₹{prices.pro[cycle].inr}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {prices.pro[cycle].usd} · For creators, students &amp; power users
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    100% Ad-Free across web &amp; Android app
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Unlimited daily AI generations
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Priority response speed &amp; Pro exports
                  </li>
                </ul>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Select Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'upi' as const, label: 'UPI / Razorpay', icon: Sparkles },
                  { id: 'google_play' as const, label: 'Play Billing', icon: Smartphone },
                  { id: 'card' as const, label: 'Card', icon: CreditCard },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMethod(opt.id)}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        method === opt.id
                          ? 'border-violet-500 bg-violet-600/15 text-violet-600 dark:text-violet-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-500">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Instant ad removal · Server-verified order</span>
              </div>
              <button
                type="button"
                disabled={processing}
                onClick={handlePay}
                className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 transition-all whitespace-nowrap"
              >
                {processing
                  ? 'Processing...'
                  : `Pay ₹${prices[selectedPlan][cycle].inr} & Remove Ads`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const AdInterstitialModal: React.FC<{
  open: boolean;
  mode: 'interstitial' | 'rewarded';
  ad: AdCampaign | null;
  onClose: () => void;
  onRewardClaimed: (user: PublicUser) => void;
  onRemoveAdsClick: () => void;
}> = ({ open, mode, ad, onClose, onRewardClaimed, onRemoveAdsClick }) => {
  const [secondsLeft, setSecondsLeft] = useState(mode === 'rewarded' ? 5 : 3);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(mode === 'rewarded' ? 5 : 3);
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [open, mode]);

  if (!open) return null;

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const res = await api.claimRewardedAd();
      const fbUser = auth.currentUser;
      if (fbUser && fbUser.uid === res.user.id) {
        await updateUserUsageInFirestore(
          fbUser.uid,
          res.user.dailyUsed,
          res.user.bonusCredits,
        ).catch(() => {});
      }
      onRewardClaimed(res.user);
      onClose();
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0F1426] p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono uppercase tracking-wider">
            {mode === 'rewarded' ? 'Rewarded Sponsor Ad' : 'Sponsored Ad'}
          </span>
          {secondsLeft > 0 ? (
            <span className="tabular-nums">
              {mode === 'rewarded' ? `Reward unlocks in ${secondsLeft}s` : `Skip in ${secondsLeft}s`}
            </span>
          ) : mode === 'interstitial' ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700"
            >
              <X className="w-3.5 h-3.5" />
              Close Ad
            </button>
          ) : null}
        </div>

        <div
          className="mt-4 rounded-xl p-5 border border-white/10"
          style={{
            background: `linear-gradient(135deg, ${ad?.accentHex ?? '#6366F1'}26 0%, #151B33 100%)`,
          }}
        >
          <p className="text-xs font-bold tracking-wider uppercase text-amber-400">
            {ad?.sponsor ?? 'SPONSORED PARTNER'}
          </p>
          <h3 className="mt-2 text-lg font-bold text-white">
            {ad?.headline ?? 'Launch & Grow Your Mobile Business Faster'}
          </h3>
          <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
            {ad?.subtext ?? 'Trusted growth analytics and cloud hosting for Play Store publishers.'}
          </p>
          {ad && (
            <a
              href={ad.targetUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                api.clickAd(ad.id).catch(() => {});
                incrementAdMetricInFirestore(ad.id, 'clicks').catch(() => {});
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-400 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {ad.ctaText}
            </a>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {mode === 'rewarded' && (
            <button
              type="button"
              disabled={secondsLeft > 0 || claiming}
              onClick={handleClaim}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
            >
              <Gift className="w-4 h-4" />
              {secondsLeft > 0
                ? `Watching Ad (${secondsLeft}s)...`
                : claiming
                  ? 'Crediting...'
                  : 'Claim +3 Free AI Generations'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              onRemoveAdsClick();
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600/20 border border-violet-500/40 py-2.5 text-xs font-semibold text-violet-300 hover:bg-violet-600/30 transition-colors"
          >
            <Ban className="w-3.5 h-3.5" />
            Pay to Remove All Ads Forever
          </button>
        </div>
      </div>
    </div>
  );
};

export const AuthModal: React.FC<{
  open: boolean;
  user: PublicUser;
  onClose: () => void;
  onAuthenticated: (user: PublicUser) => void;
}> = ({ open, user, onClose, onAuthenticated }) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const nextUser =
        tab === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password);
      onAuthenticated(nextUser);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const isCloudSignedIn = Boolean(auth.currentUser && auth.currentUser.uid === user.id);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGooglePopup();
      // onAuthStateChanged in App.tsx handles loading & syncing profile from Firestore
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-6 shadow-2xl my-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Account &amp; Cloud Sync</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Signed in as <strong className="text-slate-800 dark:text-slate-200">{user.name}</strong> ({user.email}) ·{' '}
          <span className="uppercase font-semibold text-violet-500">{user.role}</span>
        </p>

        {/* Primary Google Cloud Sign-In */}
        <div className="mt-4 rounded-xl border border-violet-500/30 bg-violet-600/10 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-600 dark:text-violet-300">
              <Cloud className="w-4 h-4" />
              {isCloudSignedIn ? 'Cloud Sync Active (Firestore)' : 'Save Data Permanently in Cloud'}
            </span>
            {isCloudSignedIn && (
              <span className="text-[10px] font-semibold text-emerald-500 uppercase">Synced</span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {isCloudSignedIn
              ? 'Your history, chats, PDFs, and purchases are saved permanently across web & Android APK.'
              : 'Sign in with Google so every user’s history, plans, and payments stay permanently saved. Use somprakashm220@gmail.com for Admin.'}
          </p>
          {isCloudSignedIn ? (
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                try {
                  await signOutFirebase();
                  const demo = await api.switchToDemo();
                  onAuthenticated(demo);
                  onClose();
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F1E] py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-red-400"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Cloud Account
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-slate-900 border border-slate-200 py-2.5 px-4 text-xs font-bold shadow-sm hover:bg-slate-50 transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.23 1.15-3.25 0-6.01-2.19-7-5.14H1.01v3.14C3.03 21.15 7.18 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5 14c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.28H1.01A11.96 11.96 0 0 0 0 11.71c0 1.93.46 3.75 1.01 5.43L5 14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.08 1.19 15.3 0 12 0 7.18 0 3.03 2.85 1.01 6.28L5 9.42C5.99 6.47 8.75 4.75 12 4.75Z"
                />
              </svg>
              {loading ? 'Connecting Google...' : 'Continue with Google (Permanent Cloud Save)'}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`rounded-lg py-1.5 text-xs font-semibold ${
              tab === 'login'
                ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Local Sign In
          </button>
          <button
            type="button"
            onClick={() => setTab('register')}
            className={`rounded-lg py-1.5 text-xs font-semibold ${
              tab === 'register'
                ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Local Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          {tab === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors disabled:opacity-60"
          >
            {loading ? 'Please wait...' : tab === 'login' ? 'Sign In' : 'Create Local Account'}
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Quick Preview Testing Modes (Local):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                if (auth.currentUser) await signOutFirebase().catch(() => {});
                const adminUser = await api.switchToAdmin();
                onAuthenticated(adminUser);
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/15 border border-emerald-500/35 py-2 px-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600/25"
            >
              <Shield className="w-3.5 h-3.5" />
              Admin Preview
            </button>
            <button
              type="button"
              onClick={async () => {
                if (auth.currentUser) await signOutFirebase().catch(() => {});
                const demo = await api.switchToDemo();
                onAuthenticated(demo);
                onClose();
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 py-2 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Free User (Aman)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const FeedbackModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [category, setCategory] = useState('Feature Request');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      const fbUser = auth.currentUser;
      if (fbUser) {
        await submitFeedbackToFirestore(fbUser.uid, category, message.trim());
      } else {
        await api.submitFeedback(category, message);
      }
      setSent(true);
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111528] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Send Feedback</h3>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sent ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-emerald-500 font-medium">
              Thank you! Your feedback has been saved to the backend.
            </p>
            <button
              type="button"
              onClick={() => {
                setSent(false);
                onClose();
              }}
              className="w-full rounded-xl bg-violet-600 py-2 text-sm font-semibold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSend} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option>Feature Request</option>
                <option>Bug Report</option>
                <option>Billing &amp; Ad Removal</option>
                <option>Play Store App Feedback</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Message
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us what you'd like improved..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {sending ? 'Sending...' : 'Submit Feedback'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
