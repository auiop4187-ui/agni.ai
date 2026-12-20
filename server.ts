import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  enhancePromptWithAgni,
  generateAgniVectorImage,
  generateStudyDeck,
  streamAgniReply,
  type IncomingAttachment,
  type IncomingTurn,
} from './server/gemini.ts';
import { store } from './server/store.ts';
import type { ResponseTone, TierId } from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getAppBaseUrl(req: express.Request): string {
  const envUrl = (process.env.APP_URL ?? '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function getBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim() || undefined;
}

function isValidTier(value: unknown): value is TierId {
  return value === 'balance' || value === 'plus' || value === 'pro';
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  setInterval(() => store.cleanupExpiredSessions(), 10 * 60 * 1000).unref?.();

  // Dynamic SEO endpoints
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getAppBaseUrl(req);
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = getAppBaseUrl(req);
    const today = new Date().toISOString().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
    res.type('application/xml').send(xml);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Public tier availability (which tiers Admin has made free for everyone)
  app.get('/api/config/tiers', (_req, res) => {
    res.json({ freeTiers: store.getFreeTiers() });
  });

  // --- Agni ID Authentication ---
  app.post('/api/auth/register', (req, res) => {
    const { handle, displayName, email, password } = req.body ?? {};
    if (
      typeof handle !== 'string' ||
      typeof displayName !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      res.status(400).json({ error: 'All registration fields are required.' });
      return;
    }

    const result = store.registerUser({ handle, displayName, email, password });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({
      user: result.user,
      token: result.token,
      freeTiers: store.getFreeTiers(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body ?? {};
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Agni ID (or email) and password are required.' });
      return;
    }

    const result = store.loginUser(identifier, password);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      user: result.user,
      token: result.token,
      freeTiers: store.getFreeTiers(),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    store.revokeSession(getBearerToken(req));
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const session = store.getSession(getBearerToken(req));
    if (!session || !session.userId) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    const profile = store.getUserProfileById(session.userId);
    if (!profile) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: profile, freeTiers: store.getFreeTiers() });
  });

  // --- Subscription Checkout (honors admin free tiers) ---
  app.post('/api/billing/checkout', (req, res) => {
    const session = store.getSession(getBearerToken(req));
    if (!session || !session.userId) {
      res.status(401).json({ error: 'Please sign in with your Agni ID before updating your plan.' });
      return;
    }

    const { tier, billingCycle, cardLast4, cardholderName } = req.body ?? {};
    if (!isValidTier(tier)) {
      res.status(400).json({ error: 'Invalid subscription tier.' });
      return;
    }
    const cycle: 'monthly' | 'annual' = billingCycle === 'annual' ? 'annual' : 'monthly';
    const freeTiers = store.getFreeTiers();
    const isFreeNow = tier === 'balance' || freeTiers[tier];

    if (!isFreeNow) {
      if (typeof cardholderName !== 'string' || cardholderName.trim().length < 2) {
        res.status(400).json({ error: 'Please enter the cardholder name for test checkout.' });
        return;
      }
      if (typeof cardLast4 !== 'string' || !/^\d{4}$/.test(cardLast4)) {
        res.status(400).json({ error: 'Please provide a valid 4-digit test card suffix.' });
        return;
      }
    }

    const current = store.getUserProfileById(session.userId);
    if (!current) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const source = tier === 'balance' ? 'default' : freeTiers[tier] ? 'admin_free' : 'paid';
    const updated = store.upgradeUserPlan(
      session.userId,
      tier,
      cycle,
      isFreeNow ? '' : cardLast4,
      source,
      current.agniId
    );
    res.json({ user: updated, freeTiers, simulated: !isFreeNow });
  });

  // --- All-Knowledge AI Chat (Requires Registered Agni ID or Admin Session) ---
  app.post('/api/chat', async (req, res) => {
    const { messages, tier } = req.body ?? {};
    if (!isValidTier(tier)) {
      res.status(400).json({ error: 'Invalid Agni mode requested.' });
      return;
    }
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 60) {
      res.status(400).json({ error: 'Please enter a message to start chatting.' });
      return;
    }

    const sanitizedTurns: IncomingTurn[] = [];
    for (const m of messages) {
      if (!m || (m.role !== 'user' && m.role !== 'assistant')) {
        continue;
      }
      const text = typeof m.content === 'string' ? m.content.trim() : '';
      if (!text) {
        // Gracefully ignore empty/interrupted message placeholders instead of failing the turn.
        continue;
      }
      sanitizedTurns.push({
        role: m.role,
        content: text.slice(0, 6000),
      });
    }

    if (sanitizedTurns.length === 0) {
      res.status(400).json({ error: 'Please type a message or attach a file.' });
      return;
    }

    const userSession = store.getSession(getBearerToken(req));
    const adminHeader = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined;
    const adminSession = store.getSession(adminHeader);
    const isAdminBypass = Boolean(adminSession?.isAdmin);

    if (!userSession?.userId && !isAdminBypass) {
      res.status(401).json({
        error: 'Please register or sign in with your Agni ID to chat with Agni.',
      });
      return;
    }

    let userName: string | undefined;

    if (userSession?.userId) {
      const profile = store.getUserProfileById(userSession.userId);
      if (!profile || profile.status === 'suspended') {
        res.status(403).json({ error: 'Your Agni ID cannot send queries right now.' });
        return;
      }
      if (!isAdminBypass && !store.userCanUseTier(profile, tier)) {
        res.status(403).json({
          error: `Agni ${tier === 'pro' ? 'Pro' : tier === 'plus' ? 'Plus' : 'Balance'} is currently restricted. Upgrade your plan or ask your administrator to enable free access.`,
          requiresUpgrade: tier,
        });
        return;
      }
      const quota = store.recordUserQuery(userSession.userId, tier);
      if (!quota.allowed) {
        res.status(429).json({ error: quota.error });
        return;
      }
      userName = profile.displayName;
    } else if (isAdminBypass) {
      userName = 'Admin';
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const useWebSearch = Boolean(req.body?.useWebSearch);
    const rawTone = req.body?.tone;
    const tone: ResponseTone =
      rawTone === 'simple' || rawTone === 'concise' || rawTone === 'academic'
        ? rawTone
        : 'balanced';

    const ALLOWED_MIME = new Set([
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/csv',
    ]);
    const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
    const attachments: IncomingAttachment[] = [];
    for (const raw of rawAttachments.slice(0, 3)) {
      if (
        raw &&
        typeof raw.name === 'string' &&
        typeof raw.mimeType === 'string' &&
        typeof raw.base64Data === 'string' &&
        ALLOWED_MIME.has(raw.mimeType) &&
        raw.base64Data.length <= 5_500_000
      ) {
        attachments.push({
          name: raw.name.slice(0, 100),
          mimeType: raw.mimeType,
          base64Data: raw.base64Data,
        });
      }
    }

    const startedAt = Date.now();
    let firstDeltaMs: number | null = null;
    let verifiedPass = false;

    try {
      let emitted = false;
      for await (const event of streamAgniReply(tier, sanitizedTurns, {
        userName,
        useWebSearch,
        tone,
        attachments,
      })) {
        if (event.type === 'meta') {
          verifiedPass = tier === 'pro';
          writeEvent({
            type: 'meta',
            thinkingDepthLabel: event.thinkingDepthLabel,
            accuracyLabel: event.accuracyLabel,
            autoGrounded: event.autoGrounded,
            usedUrlContext: event.usedUrlContext,
          });
        } else if (event.type === 'status') {
          writeEvent({ type: 'status', text: event.text });
        } else if (event.type === 'delta') {
          if (firstDeltaMs === null) {
            firstDeltaMs = Date.now() - startedAt;
          }
          emitted = true;
          writeEvent({ type: 'delta', text: event.text });
        } else if (event.type === 'thought') {
          writeEvent({ type: 'thought', text: event.text });
        } else if (event.type === 'sources') {
          writeEvent({ type: 'sources', sources: event.sources });
        }
      }
      if (!emitted) {
        writeEvent({ type: 'error', error: 'No response was returned by the model. Please try again.' });
      } else {
        writeEvent({
          type: 'done',
          thinkingMs: firstDeltaMs ?? Date.now() - startedAt,
          verifiedPass,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Agni right now.';
      console.error('[/api/chat] Gemini error:', msg);
      if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        writeEvent({
          type: 'error',
          error: 'Please check your GEMINI_API_KEY in Settings -> Secrets and try again.',
        });
      } else if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
        writeEvent({
          type: 'error',
          error: 'Rate limit reached. Please pause briefly and submit your question again.',
        });
      } else {
        writeEvent({ type: 'error', error: msg });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // --- Agni Imagine (Free-tier compatible vector artwork AI via gemini-helium) ---
  app.post('/api/imagine', async (req, res) => {
    const { prompt, style, aspectRatio } = req.body ?? {};
    if (typeof prompt !== 'string' || prompt.trim().length < 3) {
      res.status(400).json({ error: 'Please describe the image you want Agni to generate.' });
      return;
    }

    const userSession = store.getSession(getBearerToken(req));
    const adminHeader = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined;
    const adminSession = store.getSession(adminHeader);
    const isAdminBypass = Boolean(adminSession?.isAdmin);

    if (!userSession?.userId && !isAdminBypass) {
      res.status(401).json({ error: 'Please sign in with your Agni ID or admin passcode to generate artwork.' });
      return;
    }

    if (userSession?.userId) {
      const profile = store.getUserProfileById(userSession.userId);
      if (!profile || profile.status === 'suspended') {
        res.status(403).json({ error: 'Your Agni ID cannot generate images right now.' });
        return;
      }
      const freeTiers = store.getFreeTiers();
      if (!isAdminBypass && !freeTiers.image && profile.tier !== 'pro') {
        res.status(403).json({
          error: 'Image generation is available on Agni Pro or when enabled free by the Admin.',
          requiresUpgrade: 'pro',
        });
        return;
      }
      const quota = store.recordUserQuery(userSession.userId, profile.tier);
      if (!quota.allowed) {
        res.status(429).json({ error: quota.error });
        return;
      }
    }

    try {
      const result = await generateAgniVectorImage({
        prompt: prompt.trim().slice(0, 1200),
        style: typeof style === 'string' ? style : 'Digital Vector',
        aspectRatio: typeof aspectRatio === 'string' ? aspectRatio : '1:1',
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate image right now.';
      console.error('[/api/imagine] Error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  // --- Prompt Enhancer ---
  app.post('/api/prompt/enhance', async (req, res) => {
    const userSession = store.getSession(getBearerToken(req));
    const adminHeader = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined;
    const adminSession = store.getSession(adminHeader);
    if (!userSession?.userId && !adminSession?.isAdmin) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 3) {
      res.status(400).json({ error: 'Write a short prompt first.' });
      return;
    }
    try {
      const enhanced = await enhancePromptWithAgni(prompt);
      res.json({ enhanced });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to enhance prompt right now.';
      res.status(500).json({ error: msg });
    }
  });

  // --- Interactive Study Mode (Quiz & Flashcards from conversation) ---
  app.post('/api/study', async (req, res) => {
    const userSession = store.getSession(getBearerToken(req));
    const adminHeader = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : undefined;
    const adminSession = store.getSession(adminHeader);
    if (!userSession?.userId && !adminSession?.isAdmin) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const mode = req.body?.mode === 'flashcards' ? 'flashcards' : 'quiz';
    const context = typeof req.body?.context === 'string' ? req.body.context.trim() : '';
    if (context.length < 10) {
      res.status(400).json({ error: 'Start a conversation first so Agni can build a study deck.' });
      return;
    }
    try {
      const deck = await generateStudyDeck(mode, context);
      res.json(deck);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not build study deck right now.';
      console.error('[/api/study] Error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  // --- Protected Admin Console ---
  app.get('/api/admin/status', (_req, res) => {
    res.json(store.getAdminStatus());
  });

  app.post('/api/admin/setup', (req, res) => {
    const { passcode } = req.body ?? {};
    const result = store.claimAdminPasscode(typeof passcode === 'string' ? passcode : '');
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const token = store.createSession({ isAdmin: true });
    res.status(201).json({ ok: true, token });
  });

  app.post('/api/admin/login', (req, res) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !store.verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const token = store.createSession({ isAdmin: true });
    res.json({ ok: true, token });
  });

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const session = store.getSession(getBearerToken(req));
    if (!session || !session.isAdmin) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }
    next();
  };

  app.post('/api/admin/logout', (req, res) => {
    store.revokeSession(getBearerToken(req));
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json({
      stats: store.getAdminStats(),
      users: store.listUsers(),
      audit: store.getAuditLog(),
      freeTiers: store.getFreeTiers(),
      passcodeStatus: store.getAdminStatus(),
    });
  });

  // Admin toggle global free access for Agni Balance, Plus, Pro, and Image AI
  app.patch('/api/admin/free-tiers', requireAdmin, (req, res) => {
    const { balance, plus, pro, image } = req.body ?? {};
    const updated = store.setFreeTiers({
      balance: typeof balance === 'boolean' ? balance : undefined,
      plus: typeof plus === 'boolean' ? plus : undefined,
      pro: typeof pro === 'boolean' ? pro : undefined,
      image: typeof image === 'boolean' ? image : undefined,
    });
    res.json({
      freeTiers: updated,
      stats: store.getAdminStats(),
      audit: store.getAuditLog(),
    });
  });

  // Admin update individual user plan, grant free tier, or suspend/restore
  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const { tier, grantFree, status } = req.body ?? {};
    if (tier !== undefined && !isValidTier(tier)) {
      res.status(400).json({ error: 'Invalid tier.' });
      return;
    }
    if (status !== undefined && status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'Invalid user status.' });
      return;
    }
    const updated = store.adminUpdateUser(id, {
      tier,
      grantFree: typeof grantFree === 'boolean' ? grantFree : undefined,
      status,
    });
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user: updated,
      stats: store.getAdminStats(),
      audit: store.getAuditLog(),
    });
  });

  app.post('/api/admin/passcode', requireAdmin, (req, res) => {
    const { newPasscode } = req.body ?? {};
    const result = store.updateClaimedAdminPasscode(typeof newPasscode === 'string' ? newPasscode : '');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  });

  // --- Static / Vite Frontend ---
  if (IS_PROD) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (!fs.existsSync(indexFile)) {
        res.status(404).send('Build output missing. Run npm run build.');
        return;
      }
      const baseUrl = getAppBaseUrl(req);
      let html = fs.readFileSync(indexFile, 'utf-8');
      const canonicalTag = `<link rel="canonical" href="${baseUrl}/" />\n    <meta property="og:url" content="${baseUrl}/" />`;
      html = html.replace('</head>', `    ${canonicalTag}\n  </head>`);
      res.type('html').send(html);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Agni server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Agni server:', err);
  process.exit(1);
});
