import { signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountSummary,
  AdCampaign,
  AdminOverview,
  AppSettings,
  BillingOrder,
  ChatThread,
  DocumentRecord,
  FeedbackItem,
  HistoryItem,
  PlanTier,
  PlayStoreConfig,
  PublicUser,
} from '../types';

export const ADMIN_EMAIL = 'somprakashm220@gmail.com';

const DEFAULT_SETTINGS: AppSettings = {
  globalAdsEnabled: true,
  freeDailyLimit: 10,
  adFreeDailyLimit: 30,
  adFreeMonthlyInr: 99,
  adFreeLifetimeInr: 499,
  proMonthlyInr: 299,
  proLifetimeInr: 1999,
};

const DEFAULT_PLAYSTORE: PlayStoreConfig = {
  packageName: 'com.aitoolhub.app',
  sha256Fingerprint:
    'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
  admobBannerId: 'ca-app-pub-3940256099942544/6300978111',
  admobInterstitialId: 'ca-app-pub-3940256099942544/1033173712',
  playBillingSkuAdFree: 'ad_free_pass_monthly',
  playBillingSkuPro: 'pro_unlimited_monthly',
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function toIso(ts: unknown): string {
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

function getLimitForPlan(plan: PlanTier, settings: AppSettings): number {
  if (plan === 'pro') return 999999;
  if (plan === 'ad_free') return settings.adFreeDailyLimit;
  return settings.freeDailyLimit;
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function loadAppConfigFromFirestore(): Promise<{
  settings: AppSettings;
  playStore: PlayStoreConfig;
}> {
  const path = 'config/app';
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    if (!snap.exists()) {
      return { settings: DEFAULT_SETTINGS, playStore: DEFAULT_PLAYSTORE };
    }
    const d = snap.data();
    return {
      settings: {
        globalAdsEnabled: Boolean(d.globalAdsEnabled ?? true),
        freeDailyLimit: Number(d.freeDailyLimit ?? 10),
        adFreeDailyLimit: Number(d.adFreeDailyLimit ?? 30),
        adFreeMonthlyInr: Number(d.adFreeMonthlyInr ?? 99),
        adFreeLifetimeInr: Number(d.adFreeLifetimeInr ?? 499),
        proMonthlyInr: Number(d.proMonthlyInr ?? 299),
        proLifetimeInr: Number(d.proLifetimeInr ?? 1999),
      },
      playStore: {
        packageName: String(d.packageName ?? DEFAULT_PLAYSTORE.packageName),
        sha256Fingerprint: String(d.sha256Fingerprint ?? DEFAULT_PLAYSTORE.sha256Fingerprint),
        admobBannerId: String(d.admobBannerId ?? DEFAULT_PLAYSTORE.admobBannerId),
        admobInterstitialId: String(d.admobInterstitialId ?? DEFAULT_PLAYSTORE.admobInterstitialId),
        playBillingSkuAdFree: String(
          d.playBillingSkuAdFree ?? DEFAULT_PLAYSTORE.playBillingSkuAdFree,
        ),
        playBillingSkuPro: String(d.playBillingSkuPro ?? DEFAULT_PLAYSTORE.playBillingSkuPro),
      },
    };
  } catch (err) {
    // config/app may not exist yet or offline
    console.warn('Config load fallback:', err);
    return { settings: DEFAULT_SETTINGS, playStore: DEFAULT_PLAYSTORE };
  }
}

export async function ensureUserProfileInFirestore(
  fbUser: FirebaseUser,
  settings: AppSettings,
): Promise<PublicUser> {
  const uid = fbUser.uid;
  const userPath = `users/${uid}`;
  const isOwnerAdmin = fbUser.email?.toLowerCase() === ADMIN_EMAIL && fbUser.emailVerified;

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const today = todayKey();

    if (!snap.exists()) {
      const displayName = fbUser.displayName || fbUser.email?.split('@')[0] || 'User';
      const codePrefix =
        displayName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'USER';
      const role = isOwnerAdmin ? 'admin' : 'user';
      const plan: PlanTier = isOwnerAdmin ? 'pro' : 'free';

      const newDoc = {
        uid,
        name: displayName.slice(0, 120),
        email: fbUser.email || `${uid}@aitoolhub.app`,
        role,
        plan,
        adsRemoved: isOwnerAdmin,
        dailyUsed: 0,
        bonusCredits: 0,
        lastResetDate: today,
        favorites: ['ai-chat', 'ai-text-generator'],
        referralCode: `${codePrefix}${Math.floor(1000 + Math.random() * 9000)}`,
        referredCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(ref, newDoc);

      // Bootstrap admin config & starter ads if owner logs in first time
      if (isOwnerAdmin) {
        await bootstrapAdminDefaultsInFirestore();
      }

      const limit = getLimitForPlan(plan, settings);
      return {
        id: uid,
        name: newDoc.name,
        email: newDoc.email,
        role,
        plan,
        adsRemoved: newDoc.adsRemoved,
        dailyUsed: 0,
        dailyLimit: limit,
        bonusCredits: 0,
        remainingToday: plan === 'pro' ? 999999 : limit,
        lastResetDate: today,
        favorites: newDoc.favorites,
        referralCode: newDoc.referralCode,
        referredCount: 0,
        createdAt: new Date().toISOString(),
      };
    }

    const data = snap.data();
    let dailyUsed = Math.max(0, Math.round(Number(data.dailyUsed ?? 0)));
    const needsAdminUpgrade = isOwnerAdmin && data.role !== 'admin';
    if (data.lastResetDate !== today || needsAdminUpgrade) {
      if (data.lastResetDate !== today) {
        dailyUsed = 0;
      }
      await updateDoc(ref, {
        dailyUsed,
        lastResetDate: today,
        ...(needsAdminUpgrade ? { role: 'admin', plan: 'pro', adsRemoved: true } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    if (isOwnerAdmin) {
      await bootstrapAdminDefaultsInFirestore();
    }

    const plan = needsAdminUpgrade ? 'pro' : (data.plan as PlanTier) || 'free';
    const bonusCredits = Math.max(0, Math.round(Number(data.bonusCredits ?? 0)));
    const dailyLimit = getLimitForPlan(plan, settings);
    const remainingToday =
      plan === 'pro' ? 999999 : Math.max(0, dailyLimit + bonusCredits - dailyUsed);

    return {
      id: uid,
      name: String(data.name || 'User'),
      email: String(data.email || ''),
      role: needsAdminUpgrade ? 'admin' : ((data.role as 'admin' | 'user') || 'user'),
      plan,
      adsRemoved: needsAdminUpgrade || Boolean(data.adsRemoved) || plan !== 'free',
      dailyUsed,
      dailyLimit,
      bonusCredits,
      remainingToday,
      lastResetDate: today,
      favorites: Array.isArray(data.favorites) ? data.favorites.map(String) : [],
      referralCode: String(data.referralCode || 'USER1000'),
      referredCount: Math.max(0, Math.round(Number(data.referredCount ?? 0))),
      createdAt: toIso(data.createdAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

async function bootstrapAdminDefaultsInFirestore(): Promise<void> {
  const cfgRef = doc(db, 'config', 'app');
  const cfgSnap = await getDoc(cfgRef);
  if (!cfgSnap.exists()) {
    await setDoc(cfgRef, {
      ...DEFAULT_SETTINGS,
      ...DEFAULT_PLAYSTORE,
      updatedAt: serverTimestamp(),
    });
  }

  const adsSnap = await getDocs(collection(db, 'ads'));
  if (adsSnap.empty) {
    const starterAds = [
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
        impressions: 0,
        clicks: 0,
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
        impressions: 0,
        clicks: 0,
      },
    ];
    for (const ad of starterAds) {
      await setDoc(doc(db, 'ads', ad.id), {
        sponsor: ad.sponsor,
        headline: ad.headline,
        subtext: ad.subtext,
        ctaText: ad.ctaText,
        targetUrl: ad.targetUrl,
        badgeText: ad.badgeText,
        accentHex: ad.accentHex,
        active: ad.active,
        impressions: ad.impressions,
        clicks: ad.clicks,
        createdAt: serverTimestamp(),
      });
    }
  }
}

export async function updateUserUsageInFirestore(
  uid: string,
  dailyUsed: number,
  bonusCredits?: number,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyUsed: Math.max(0, Math.round(dailyUsed)),
      ...(typeof bonusCredits === 'number'
        ? { bonusCredits: Math.max(0, Math.round(bonusCredits)) }
        : {}),
      lastResetDate: todayKey(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateFavoritesInFirestore(uid: string, favorites: string[]): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      favorites: favorites.slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveHistoryToFirestore(
  uid: string,
  entry: Omit<HistoryItem, 'id' | 'createdAt'>,
): Promise<HistoryItem> {
  const id = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/history/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'history', id), {
      userId: uid,
      toolId: entry.toolId.slice(0, 80),
      toolTitle: entry.toolTitle.slice(0, 100),
      prompt: entry.prompt.slice(0, 4000),
      output: entry.output.slice(0, 40000),
      createdAt: serverTimestamp(),
    });
    return {
      ...entry,
      id,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadHistoryFromFirestore(uid: string): Promise<HistoryItem[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(collection(db, 'users', uid, 'history'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          toolId: String(x.toolId),
          toolTitle: String(x.toolTitle),
          prompt: String(x.prompt),
          output: String(x.output),
          createdAt: toIso(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteHistoryFromFirestore(uid: string, historyId: string): Promise<void> {
  const path = `users/${uid}/history/${historyId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'history', historyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveChatToFirestore(uid: string, thread: ChatThread): Promise<void> {
  const path = `users/${uid}/chats/${thread.id}`;
  try {
    const ref = doc(db, 'users', uid, 'chats', thread.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        title: thread.title.slice(0, 120),
        messages: thread.messages.slice(-100),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: thread.title.slice(0, 120),
        messages: thread.messages.slice(-100),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadChatsFromFirestore(uid: string): Promise<ChatThread[]> {
  const path = `users/${uid}/chats`;
  try {
    const q = query(collection(db, 'users', uid, 'chats'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          title: String(x.title),
          messages: Array.isArray(x.messages) ? x.messages : [],
          updatedAt: toIso(x.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveDocumentToFirestore(uid: string, docRec: DocumentRecord): Promise<void> {
  const path = `users/${uid}/documents/${docRec.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'documents', docRec.id), {
      userId: uid,
      fileName: docRec.fileName.slice(0, 200),
      fileSizeBytes: Math.max(0, Math.round(Number(docRec.fileSizeBytes ?? 0))),
      question: docRec.question.slice(0, 1000),
      analysis: docRec.analysis.slice(0, 40000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadDocumentsFromFirestore(uid: string): Promise<DocumentRecord[]> {
  const path = `users/${uid}/documents`;
  try {
    const q = query(collection(db, 'users', uid, 'documents'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          fileName: String(x.fileName),
          fileSizeBytes: Number(x.fileSizeBytes ?? 0),
          question: String(x.question),
          analysis: String(x.analysis),
          createdAt: toIso(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUpgradeOrderToFirestore(
  uid: string,
  plan: Exclude<PlanTier, 'free'>,
  billingCycle: 'monthly' | 'lifetime',
  paymentMethod: 'upi' | 'google_play' | 'card',
  settings: AppSettings,
): Promise<BillingOrder> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const amountInr =
    plan === 'ad_free'
      ? billingCycle === 'lifetime'
        ? settings.adFreeLifetimeInr
        : settings.adFreeMonthlyInr
      : billingCycle === 'lifetime'
        ? settings.proLifetimeInr
        : settings.proMonthlyInr;
  const amountUsd = Math.round((amountInr / 50) * 100) / 100;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      plan,
      adsRemoved: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'orders', orderId), {
      userId: uid,
      plan,
      billingCycle,
      amountInr,
      amountUsd,
      paymentMethod,
      status: 'paid',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      id: orderId,
      userId: uid,
      plan,
      billingCycle,
      amountInr,
      amountUsd,
      paymentMethod,
      status: 'paid',
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/orders/${orderId}`);
  }
}

export async function loadUserOrdersFromFirestore(uid: string): Promise<BillingOrder[]> {
  const path = `users/${uid}/orders`;
  try {
    const q = query(collection(db, 'users', uid, 'orders'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          plan: x.plan as Exclude<PlanTier, 'free'>,
          billingCycle: x.billingCycle as 'monthly' | 'lifetime',
          amountInr: Number(x.amountInr),
          amountUsd: Number(x.amountUsd),
          paymentMethod: x.paymentMethod as 'upi' | 'google_play' | 'card',
          status: 'paid' as const,
          createdAt: toIso(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadActiveAdsFromFirestore(): Promise<AdCampaign[]> {
  const path = 'ads';
  try {
    const q = query(collection(db, 'ads'), where('active', '==', true));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        sponsor: String(x.sponsor),
        headline: String(x.headline),
        subtext: String(x.subtext || ''),
        ctaText: String(x.ctaText),
        targetUrl: String(x.targetUrl),
        badgeText: String(x.badgeText || 'Sponsored'),
        accentHex: String(x.accentHex || '#8B5CF6'),
        active: Boolean(x.active),
        impressions: Number(x.impressions ?? 0),
        clicks: Number(x.clicks ?? 0),
      };
    });
  } catch {
    return [];
  }
}

export async function loadAccountSummaryFromFirestore(
  uid: string,
  playStorePackage: string,
): Promise<AccountSummary> {
  const [historySnap, docsSnap, orders] = await Promise.all([
    getDocs(query(collection(db, 'users', uid, 'history'), where('userId', '==', uid))),
    getDocs(query(collection(db, 'users', uid, 'documents'), where('userId', '==', uid))),
    loadUserOrdersFromFirestore(uid),
  ]);
  return {
    userGenerations: historySnap.size,
    userDocuments: docsSnap.size,
    recentOrders: orders,
    playStorePackage,
  };
}

export async function incrementAdMetricInFirestore(
  adId: string,
  field: 'impressions' | 'clicks',
): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'ads', adId), {
      [field]: increment(1),
    });
  } catch {
    // non-fatal metric tracking
  }
}

export async function submitFeedbackToFirestore(
  uid: string,
  category: string,
  message: string,
): Promise<void> {
  const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `feedback/${id}`;
  try {
    await setDoc(doc(db, 'feedback', id), {
      userId: uid,
      category: category.slice(0, 60),
      message: message.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ================= ADMIN FIRESTORE OPERATIONS =================

export async function loadAdminOverviewFromFirestore(): Promise<AdminOverview> {
  const { settings, playStore } = await loadAppConfigFromFirestore();
  try {
    const [usersSnap, adsSnap, ordersSnap, feedbackSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'ads')),
      getDocs(collectionGroup(db, 'orders')),
      getDocs(collection(db, 'feedback')),
    ]);

    const users: PublicUser[] = usersSnap.docs.map((d) => {
      const x = d.data();
      const plan = (x.plan as PlanTier) || 'free';
      const limit = getLimitForPlan(plan, settings);
      const dailyUsed = Number(x.dailyUsed ?? 0);
      const bonusCredits = Number(x.bonusCredits ?? 0);
      return {
        id: d.id,
        name: String(x.name || 'User'),
        email: String(x.email || ''),
        role: (x.role as 'admin' | 'user') || 'user',
        plan,
        adsRemoved: Boolean(x.adsRemoved) || plan !== 'free',
        dailyUsed,
        dailyLimit: limit,
        bonusCredits,
        remainingToday: plan === 'pro' ? 999999 : Math.max(0, limit + bonusCredits - dailyUsed),
        lastResetDate: String(x.lastResetDate || todayKey()),
        favorites: Array.isArray(x.favorites) ? x.favorites.map(String) : [],
        referralCode: String(x.referralCode || ''),
        referredCount: Number(x.referredCount ?? 0),
        createdAt: toIso(x.createdAt),
      };
    });

    const adCampaigns: AdCampaign[] = adsSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        sponsor: String(x.sponsor),
        headline: String(x.headline),
        subtext: String(x.subtext || ''),
        ctaText: String(x.ctaText),
        targetUrl: String(x.targetUrl),
        badgeText: String(x.badgeText || 'Sponsored'),
        accentHex: String(x.accentHex || '#8B5CF6'),
        active: Boolean(x.active),
        impressions: Number(x.impressions ?? 0),
        clicks: Number(x.clicks ?? 0),
      };
    });

    const orders: BillingOrder[] = ordersSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          plan: x.plan as Exclude<PlanTier, 'free'>,
          billingCycle: x.billingCycle as 'monthly' | 'lifetime',
          amountInr: Number(x.amountInr ?? 0),
          amountUsd: Number(x.amountUsd ?? 0),
          paymentMethod: x.paymentMethod as 'upi' | 'google_play' | 'card',
          status: 'paid' as const,
          createdAt: toIso(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const feedback: FeedbackItem[] = feedbackSnap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: String(x.userId),
          category: String(x.category),
          message: String(x.message),
          createdAt: toIso(x.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const totalAdImpressions = adCampaigns.reduce((acc, a) => acc + a.impressions, 0);
    const totalAdClicks = adCampaigns.reduce((acc, a) => acc + a.clicks, 0);
    const totalSubscriptionRevenueInr = orders.reduce((acc, o) => acc + o.amountInr, 0);

    return {
      totalUsers: users.length,
      totalGenerations: users.reduce((acc, u) => acc + u.dailyUsed, 0),
      totalDocuments: 0,
      totalAdImpressions,
      totalAdClicks,
      estimatedAdRevenueInr:
        Math.round((totalAdImpressions * 0.45 + totalAdClicks * 4.2) * 100) / 100,
      totalSubscriptionRevenueInr,
      users,
      adCampaigns,
      orders,
      feedback,
      playStore,
      settings,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_overview');
  }
}

export async function adminUpdateUserInFirestore(
  targetUid: string,
  patch: { plan?: PlanTier; adsRemoved?: boolean; addBonusCredits?: number; currentBonus?: number },
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.plan) {
      updates.plan = patch.plan;
      updates.adsRemoved = patch.plan !== 'free' ? true : Boolean(patch.adsRemoved);
    }
    if (typeof patch.adsRemoved === 'boolean') {
      updates.adsRemoved = patch.adsRemoved;
    }
    if (typeof patch.addBonusCredits === 'number') {
      updates.bonusCredits = Math.max(0, (patch.currentBonus ?? 0) + patch.addBonusCredits);
    }
    await updateDoc(doc(db, 'users', targetUid), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminCreateAdInFirestore(payload: {
  sponsor: string;
  headline: string;
  subtext: string;
  ctaText: string;
  targetUrl: string;
}): Promise<void> {
  const id = `ad_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const rawUrl = payload.targetUrl.trim();
  const safeUrl = rawUrl.length >= 4 ? rawUrl : 'https://example.com';
  try {
    await setDoc(doc(db, 'ads', id), {
      sponsor: payload.sponsor.trim().toUpperCase().slice(0, 60),
      headline: payload.headline.trim().slice(0, 140),
      subtext: payload.subtext.trim().slice(0, 240),
      ctaText: (payload.ctaText.trim() || 'Try Now').slice(0, 40),
      targetUrl: safeUrl.slice(0, 300),
      badgeText: 'Sponsored',
      accentHex: '#8B5CF6',
      active: true,
      impressions: 0,
      clicks: 0,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `ads/${id}`);
  }
}

export async function adminToggleAdInFirestore(adId: string, nextActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'ads', adId), { active: nextActive });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `ads/${adId}`);
  }
}

export async function adminDeleteAdInFirestore(adId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ads', adId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ads/${adId}`);
  }
}

export async function adminSaveConfigInFirestore(
  settings: AppSettings,
  playStore: PlayStoreConfig,
): Promise<void> {
  try {
    await setDoc(doc(db, 'config', 'app'), {
      globalAdsEnabled: Boolean(settings.globalAdsEnabled),
      freeDailyLimit: Math.max(1, Math.round(Number(settings.freeDailyLimit))),
      adFreeDailyLimit: Math.max(1, Math.round(Number(settings.adFreeDailyLimit))),
      adFreeMonthlyInr: Math.max(1, Math.round(Number(settings.adFreeMonthlyInr))),
      adFreeLifetimeInr: Math.max(1, Math.round(Number(settings.adFreeLifetimeInr))),
      proMonthlyInr: Math.max(1, Math.round(Number(settings.proMonthlyInr))),
      proLifetimeInr: Math.max(1, Math.round(Number(settings.proLifetimeInr))),
      packageName: (playStore.packageName || 'com.aitoolhub.app').trim().slice(0, 120),
      sha256Fingerprint: (playStore.sha256Fingerprint || '').trim().slice(0, 200),
      admobBannerId: (playStore.admobBannerId || '').trim().slice(0, 120),
      admobInterstitialId: (playStore.admobInterstitialId || '').trim().slice(0, 120),
      playBillingSkuAdFree: (playStore.playBillingSkuAdFree || '').trim().slice(0, 80),
      playBillingSkuPro: (playStore.playBillingSkuPro || '').trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/app');
  }
}
