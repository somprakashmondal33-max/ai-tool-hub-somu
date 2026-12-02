import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { analyzePdfWithGemini, runChatTurn, runToolGeneration } from './server/gemini.ts';
import { store, toPublicUser, verifyPassword } from './server/store.ts';
import { AI_TOOLS } from './server/toolsConfig.ts';

dotenv.config();

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(process.cwd() + '_aitoolhub_secret').digest('hex');

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as FirebaseAppletConfig;
    }
  } catch {
    // ignore
  }
  return {};
}

const FIREBASE_CFG = loadFirebaseConfig();

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
} | null> {
  if (!FIREBASE_CFG.apiKey || !idToken) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_CFG.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || !u.email) return null;
    return {
      uid: u.localId,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
      name: u.displayName || u.email.split('@')[0] || 'User',
    };
  } catch {
    return null;
  }
}

function signToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return typeof parsed.uid === 'string' ? parsed.uid : null;
  } catch {
    return null;
  }
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

function resolveUserId(req: Request): string {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const uid = verifyToken(auth.slice(7).trim());
    if (uid && store.getUserById(uid)) return uid;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.ai_tool_hub_session) {
    const uid = verifyToken(cookies.ai_tool_hub_session);
    if (uid && store.getUserById(uid)) return uid;
  }
  return store.getDefaultDemoUser().id;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const uid = resolveUserId(req);
  const user = store.getUserById(uid);
  if (!user || user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `ai_tool_hub_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`,
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Play Store Trusted Web Activity (TWA) Digital Asset Links endpoint
  app.get('/.well-known/assetlinks.json', async (_req: Request, res: Response) => {
    let cfg = store.getPlayStoreConfig();
    if (FIREBASE_CFG.projectId && FIREBASE_CFG.firestoreDatabaseId) {
      try {
        const fsRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CFG.projectId)}/databases/${encodeURIComponent(FIREBASE_CFG.firestoreDatabaseId)}/documents/config/app`,
        );
        if (fsRes.ok) {
          const fsDoc = (await fsRes.json()) as {
            fields?: {
              packageName?: { stringValue?: string };
              sha256Fingerprint?: { stringValue?: string };
            };
          };
          const pkg = fsDoc.fields?.packageName?.stringValue;
          const sha = fsDoc.fields?.sha256Fingerprint?.stringValue;
          if (pkg && sha) {
            cfg = { ...cfg, packageName: pkg, sha256Fingerprint: sha };
          }
        }
      } catch {
        // fall back to local store config
      }
    }
    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: cfg.packageName,
          sha256_cert_fingerprints: [cfg.sha256Fingerprint],
        },
      },
    ]);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/settings', (_req: Request, res: Response) => {
    res.json({ settings: store.getSettings() });
  });

  // Auth endpoints
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const user = store.getUserById(uid) ?? store.getDefaultDemoUser();
    const token = signToken(user.id);
    res.json({
      user: toPublicUser(user, store.getSettings()),
      token,
      settings: store.getSettings(),
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { name, email, password } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (store.getUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const created = store.createUser(name, email, password);
    const token = signToken(created.id);
    setSessionCookie(res, token);
    res.status(201).json({
      user: toPublicUser(created, store.getSettings()),
      token,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const user = store.getUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken(user.id);
    setSessionCookie(res, token);
    res.json({
      user: toPublicUser(user, store.getSettings()),
      token,
    });
  });

  app.post('/api/auth/demo', (_req: Request, res: Response) => {
    const demo = store.getDefaultDemoUser();
    const token = signToken(demo.id);
    setSessionCookie(res, token);
    res.json({
      user: toPublicUser(demo, store.getSettings()),
      token,
    });
  });

  app.post('/api/auth/admin-session', (_req: Request, res: Response) => {
    const admin = store.getAdminUser();
    const token = signToken(admin.id);
    setSessionCookie(res, token);
    res.json({
      user: toPublicUser(admin, store.getSettings()),
      token,
    });
  });

  app.post('/api/auth/firebase-sync', async (req: Request, res: Response) => {
    const {
      idToken,
      name,
      plan,
      adsRemoved,
      dailyUsed,
      bonusCredits,
      favorites,
      referralCode,
      referredCount,
      settings,
    } = req.body ?? {};
    if (typeof idToken !== 'string' || !idToken) {
      res.status(400).json({ error: 'Firebase idToken is required.' });
      return;
    }
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired Firebase token.' });
      return;
    }

    if (
      verified.email.toLowerCase() === 'somprakashm220@gmail.com' &&
      verified.emailVerified &&
      settings &&
      typeof settings === 'object'
    ) {
      store.updateSettings(settings);
    }

    const synced = store.syncFirebaseUser({
      uid: verified.uid,
      name: typeof name === 'string' && name.trim() ? name.trim() : verified.name,
      email: verified.email,
      emailVerified: verified.emailVerified,
      plan: plan === 'free' || plan === 'ad_free' || plan === 'pro' ? plan : undefined,
      adsRemoved: typeof adsRemoved === 'boolean' ? adsRemoved : undefined,
      dailyUsed: typeof dailyUsed === 'number' ? dailyUsed : undefined,
      bonusCredits: typeof bonusCredits === 'number' ? bonusCredits : undefined,
      favorites: Array.isArray(favorites) ? favorites.map(String) : undefined,
      referralCode: typeof referralCode === 'string' ? referralCode : undefined,
      referredCount: typeof referredCount === 'number' ? referredCount : undefined,
    });

    const token = signToken(synced.id);
    setSessionCookie(res, token);
    res.json({
      user: toPublicUser(synced, store.getSettings()),
      token,
      settings: store.getSettings(),
    });
  });

  // Tools catalog
  app.get('/api/tools', (_req: Request, res: Response) => {
    res.json({
      tools: AI_TOOLS.map(({ systemInstruction: _sys, ...rest }) => rest),
    });
  });

  // Run an AI tool
  app.post('/api/tools/:toolId/run', async (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { toolId } = req.params;
    const tool = AI_TOOLS.find((t) => t.id === toolId);
    if (!tool) {
      res.status(404).json({ error: 'Tool not found.' });
      return;
    }

    const { prompt, options } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length < 2) {
      res.status(400).json({ error: 'Please enter a prompt or text to process.' });
      return;
    }

    const check = store.canUseCredit(uid);
    if (!check.allowed) {
      res.status(402).json({
        error:
          'Daily free usage limit reached. Watch a short sponsored ad for +3 credits or upgrade to remove limits and ads.',
        code: 'QUOTA_EXCEEDED',
        user: check.publicUser,
      });
      return;
    }

    try {
      const output = await runToolGeneration({
        systemInstruction: tool.systemInstruction,
        prompt: prompt.trim(),
        options: typeof options === 'object' && options ? options : undefined,
      });

      const updatedUser = store.consumeCredit(uid);
      const historyItem = store.addHistory({
        userId: uid,
        toolId: tool.id,
        toolTitle: tool.title,
        prompt: prompt.trim().slice(0, 220),
        output,
      });

      const settings = store.getSettings();
      const shouldShowInterstitial =
        settings.globalAdsEnabled &&
        !updatedUser.adsRemoved &&
        updatedUser.dailyUsed > 0 &&
        updatedUser.dailyUsed % 3 === 0;

      res.json({
        output,
        historyItem,
        user: updatedUser,
        shouldShowInterstitial,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Toggle favorite tool
  app.post('/api/tools/favorite', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { toolId } = req.body ?? {};
    if (typeof toolId !== 'string') {
      res.status(400).json({ error: 'toolId is required.' });
      return;
    }
    const favorites = store.toggleFavorite(uid, toolId);
    res.json({ favorites });
  });

  // History endpoints
  app.get('/api/history', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    res.json({ history: store.getHistory(uid) });
  });

  app.delete('/api/history/:id', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    store.deleteHistory(uid, req.params.id);
    res.json({ ok: true });
  });

  // Multi-turn streaming AI Chat
  app.get('/api/chats', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    res.json({ chats: store.getChats(uid) });
  });

  app.post('/api/chats/stream', async (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { chatId, message } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const check = store.canUseCredit(uid);
    if (!check.allowed) {
      res.status(402).json({
        error: 'Daily free usage limit reached. Watch a rewarded ad or upgrade to Ad-Free / Pro.',
        code: 'QUOTA_EXCEEDED',
      });
      return;
    }

    const existing = typeof chatId === 'string' ? store.getChatById(uid, chatId) : undefined;
    const historyMsgs = existing ? existing.messages : [];

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      const fullReply = await runChatTurn({
        history: historyMsgs,
        message: message.trim(),
        onChunk: (chunk) => {
          res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`);
        },
      });

      const thread = store.upsertChatMessage(uid, existing?.id, message.trim(), fullReply);
      const updatedUser = store.consumeCredit(uid);
      store.addHistory({
        userId: uid,
        toolId: 'ai-chat',
        toolTitle: 'AI Chat',
        prompt: message.trim().slice(0, 160),
        output: fullReply,
      });

      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          chat: thread,
          user: updatedUser,
        })}\n\n`,
      );
      res.end();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chat stream failed.';
      res.write(`data: ${JSON.stringify({ type: 'error', error: msg })}\n\n`);
      res.end();
    }
  });

  // PDF Document Analysis
  app.get('/api/documents', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    res.json({ documents: store.getDocuments(uid) });
  });

  app.post('/api/documents/analyze', async (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { fileName, fileSizeBytes, base64Data, question } = req.body ?? {};
    if (typeof base64Data !== 'string' || base64Data.length < 20) {
      res.status(400).json({ error: 'Valid PDF file data is required.' });
      return;
    }
    const check = store.canUseCredit(uid);
    if (!check.allowed) {
      res.status(402).json({
        error: 'Daily limit reached. Watch a rewarded ad or upgrade to Pro.',
        code: 'QUOTA_EXCEEDED',
      });
      return;
    }

    try {
      const cleanName = typeof fileName === 'string' ? fileName : 'document.pdf';
      const promptQ =
        typeof question === 'string' && question.trim()
          ? question.trim()
          : 'Summarize the key points, structure, and important details of this PDF.';

      const analysis = await analyzePdfWithGemini({
        base64Data,
        fileName: cleanName,
        question: promptQ,
      });

      const doc = store.addDocument({
        userId: uid,
        fileName: cleanName,
        fileSizeBytes: Number(fileSizeBytes) || 0,
        question: promptQ,
        analysis,
      });
      const updatedUser = store.consumeCredit(uid);
      store.addHistory({
        userId: uid,
        toolId: 'ai-pdf-docs',
        toolTitle: 'Documents (PDF)',
        prompt: `${cleanName}: ${promptQ}`.slice(0, 180),
        output: analysis,
      });

      res.json({ document: doc, user: updatedUser });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF analysis failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Ad Serving & Rewarded Ads
  app.get('/api/ads/serve', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const user = store.getUserById(uid) ?? store.getDefaultDemoUser();
    const pub = toPublicUser(user, store.getSettings());
    if (pub.adsRemoved || !store.getSettings().globalAdsEnabled) {
      res.json({ showAds: false, ad: null });
      return;
    }
    const hint = req.query.slot ? Number(req.query.slot) : undefined;
    const ad = store.getServeAd(Number.isFinite(hint) ? hint : undefined);
    res.json({ showAds: Boolean(ad), ad });
  });

  app.post('/api/ads/:id/click', (req: Request, res: Response) => {
    const ad = store.trackAdClick(req.params.id);
    res.json({ ok: true, ad });
  });

  app.post('/api/ads/reward', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const user = store.grantBonusCredits(uid, 3);
    res.json({
      ok: true,
      creditsAdded: 3,
      user,
    });
  });

  // Billing & Ad-Removal Checkout
  app.post('/api/billing/checkout', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { plan, billingCycle, paymentMethod } = req.body ?? {};
    if (plan !== 'ad_free' && plan !== 'pro') {
      res.status(400).json({ error: 'Select Ad-Free Pass or Pro Unlimited plan.' });
      return;
    }
    const cycle = billingCycle === 'lifetime' ? 'lifetime' : 'monthly';
    const method =
      paymentMethod === 'google_play' || paymentMethod === 'card' ? paymentMethod : 'upi';

    const result = store.upgradePlan(uid, plan, cycle, method);
    res.json({
      ok: true,
      user: result.user,
      order: result.order,
    });
  });

  app.post('/api/billing/reset-demo', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const user = store.downgradeToFreeDemo(uid);
    res.json({ ok: true, user });
  });

  app.get('/api/billing/orders', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    res.json({ orders: store.getOrders(uid) });
  });

  // Personal account summary (safe for all users)
  app.get('/api/account/summary', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    res.json({ summary: store.getUserSummary(uid) });
  });

  // Referrals & Feedback
  app.post('/api/referral/redeem', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { code } = req.body ?? {};
    const result = store.redeemReferral(uid, typeof code === 'string' ? code : '');
    if (!result.ok) {
      res.status(400).json({ error: result.message, user: result.user });
      return;
    }
    res.json(result);
  });

  app.post('/api/feedback', (req: Request, res: Response) => {
    const uid = resolveUserId(req);
    const { category, message } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length < 3) {
      res.status(400).json({ error: 'Please write a short feedback message.' });
      return;
    }
    const item = store.addFeedback(
      uid,
      typeof category === 'string' ? category : 'General',
      message.trim(),
    );
    res.status(201).json({ feedback: item });
  });

  // ================= ADMIN-ONLY ROUTES =================
  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    res.json({ overview: store.getAdminOverview() });
  });

  app.post('/api/admin/users/:userId', requireAdmin, (req: Request, res: Response) => {
    const { plan, adsRemoved, addBonusCredits } = req.body ?? {};
    const updated = store.adminUpdateUser(req.params.userId, {
      ...(plan === 'free' || plan === 'ad_free' || plan === 'pro' ? { plan } : {}),
      ...(typeof adsRemoved === 'boolean' ? { adsRemoved } : {}),
      ...(typeof addBonusCredits === 'number' ? { addBonusCredits } : {}),
    });
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  });

  app.post('/api/admin/ads', requireAdmin, (req: Request, res: Response) => {
    const { sponsor, headline, subtext, ctaText, targetUrl, accentHex } = req.body ?? {};
    if (typeof sponsor !== 'string' || typeof headline !== 'string' || !sponsor.trim() || !headline.trim()) {
      res.status(400).json({ error: 'Sponsor and headline are required.' });
      return;
    }
    const campaign = store.createAdCampaign({
      sponsor,
      headline,
      subtext: typeof subtext === 'string' ? subtext : '',
      ctaText: typeof ctaText === 'string' ? ctaText : 'Learn More',
      targetUrl: typeof targetUrl === 'string' ? targetUrl : 'https://example.com',
      accentHex: typeof accentHex === 'string' ? accentHex : '#8B5CF6',
    });
    res.status(201).json({ campaign });
  });

  app.patch('/api/admin/ads/:id/toggle', requireAdmin, (req: Request, res: Response) => {
    const campaign = store.toggleAdCampaign(req.params.id);
    if (!campaign) {
      res.status(404).json({ error: 'Ad campaign not found.' });
      return;
    }
    res.json({ campaign });
  });

  app.delete('/api/admin/ads/:id', requireAdmin, (req: Request, res: Response) => {
    store.deleteAdCampaign(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    const body = req.body ?? {};
    const settings = store.updateSettings({
      ...(typeof body.globalAdsEnabled === 'boolean' ? { globalAdsEnabled: body.globalAdsEnabled } : {}),
      ...(Number.isFinite(Number(body.freeDailyLimit)) && Number(body.freeDailyLimit) >= 1
        ? { freeDailyLimit: Math.round(Number(body.freeDailyLimit)) }
        : {}),
      ...(Number.isFinite(Number(body.adFreeDailyLimit)) && Number(body.adFreeDailyLimit) >= 1
        ? { adFreeDailyLimit: Math.round(Number(body.adFreeDailyLimit)) }
        : {}),
      ...(Number.isFinite(Number(body.adFreeMonthlyInr)) && Number(body.adFreeMonthlyInr) >= 1
        ? { adFreeMonthlyInr: Math.round(Number(body.adFreeMonthlyInr)) }
        : {}),
      ...(Number.isFinite(Number(body.adFreeLifetimeInr)) && Number(body.adFreeLifetimeInr) >= 1
        ? { adFreeLifetimeInr: Math.round(Number(body.adFreeLifetimeInr)) }
        : {}),
      ...(Number.isFinite(Number(body.proMonthlyInr)) && Number(body.proMonthlyInr) >= 1
        ? { proMonthlyInr: Math.round(Number(body.proMonthlyInr)) }
        : {}),
      ...(Number.isFinite(Number(body.proLifetimeInr)) && Number(body.proLifetimeInr) >= 1
        ? { proLifetimeInr: Math.round(Number(body.proLifetimeInr)) }
        : {}),
    });
    res.json({ settings });
  });

  app.post('/api/admin/playstore', requireAdmin, (req: Request, res: Response) => {
    const {
      packageName,
      sha256Fingerprint,
      admobBannerId,
      admobInterstitialId,
      playBillingSkuAdFree,
      playBillingSkuPro,
    } = req.body ?? {};

    const updated = store.updatePlayStoreConfig({
      ...(typeof packageName === 'string' && packageName.trim() ? { packageName: packageName.trim() } : {}),
      ...(typeof sha256Fingerprint === 'string' && sha256Fingerprint.trim()
        ? { sha256Fingerprint: sha256Fingerprint.trim() }
        : {}),
      ...(typeof admobBannerId === 'string' ? { admobBannerId: admobBannerId.trim() } : {}),
      ...(typeof admobInterstitialId === 'string'
        ? { admobInterstitialId: admobInterstitialId.trim() }
        : {}),
      ...(typeof playBillingSkuAdFree === 'string'
        ? { playBillingSkuAdFree: playBillingSkuAdFree.trim() }
        : {}),
      ...(typeof playBillingSkuPro === 'string' ? { playBillingSkuPro: playBillingSkuPro.trim() } : {}),
    });
    res.json({ playStore: updated });
  });

  // Error middleware
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Tool Hub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
