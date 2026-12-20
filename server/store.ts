import crypto from 'node:crypto';
import type { AdminStats, AuditEntry, FreeTierFlags, TierId, UserProfile } from '../src/types.ts';

interface StoredUser {
  id: string;
  agniId: string;
  displayName: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  tier: TierId;
  planSource: 'default' | 'paid' | 'admin_free';
  status: 'active' | 'suspended';
  createdAt: string;
  queriesCount: number;
  dailyQueries: number;
  dailyResetDay: string;
  lastActiveAt: string;
  billingCycle?: 'monthly' | 'annual';
  cardLast4?: string;
}

interface SessionRecord {
  token: string;
  userId?: string;
  isAdmin: boolean;
  expiresAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export const TIER_DAILY_LIMITS: Record<TierId, number> = {
  balance: 20,
  plus: 120,
  pro: Number.MAX_SAFE_INTEGER,
};

export const TIER_MONTHLY_REVENUE: Record<TierId, number> = {
  balance: 0,
  plus: 9,
  pro: 24,
};

const TIER_RANK: Record<TierId, number> = { balance: 0, plus: 1, pro: 2 };

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyHash(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function normalizeAgniHandle(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase().replace(/@agni\.id$/i, '').replace(/^@/, '');
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(cleaned)) {
    return null;
  }
  return `${cleaned}@agni.id`;
}

export function toPublicProfile(user: StoredUser): UserProfile {
  const currentDay = todayKey();
  return {
    id: user.id,
    agniId: user.agniId,
    displayName: user.displayName,
    email: user.email,
    tier: user.tier,
    planSource: user.planSource,
    status: user.status,
    createdAt: user.createdAt,
    queriesCount: user.queriesCount,
    dailyQueries: user.dailyResetDay === currentDay ? user.dailyQueries : 0,
    lastActiveAt: user.lastActiveAt,
    billingCycle: user.billingCycle,
    cardLast4: user.cardLast4,
  };
}

class MemoryStore {
  private usersById = new Map<string, StoredUser>();
  private userIdByHandle = new Map<string, string>();
  private userIdByEmail = new Map<string, string>();
  private sessions = new Map<string, SessionRecord>();
  private auditLog: AuditEntry[] = [];

  // Admin-controlled global free access flags for all registered users.
  private freeTiers: FreeTierFlags = {
    balance: true,
    plus: false,
    pro: false,
    image: false,
  };

  // Claimed one-time admin passcode hash (only used when process.env.ADMIN_PASSCODE is unset).
  private claimedAdminCred: { salt: string; hash: string } | null = null;

  constructor() {
    this.logAudit('system', 'system', 'Agni chatbot server initialized');
  }

  private logAudit(action: string, actor: string, detail: string) {
    this.auditLog.unshift({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      action,
      actor,
      detail,
    });
    if (this.auditLog.length > 80) {
      this.auditLog.length = 80;
    }
  }

  getFreeTiers(): FreeTierFlags {
    return { ...this.freeTiers };
  }

  setFreeTiers(updates: Partial<FreeTierFlags>): FreeTierFlags {
    if (typeof updates.balance === 'boolean') {
      this.freeTiers.balance = updates.balance;
    }
    if (typeof updates.plus === 'boolean') {
      this.freeTiers.plus = updates.plus;
    }
    if (typeof updates.pro === 'boolean') {
      this.freeTiers.pro = updates.pro;
    }
    if (typeof updates.image === 'boolean') {
      this.freeTiers.image = updates.image;
    }
    this.logAudit(
      'admin_free_tiers',
      'admin',
      `Free access updated — Balance: ${this.freeTiers.balance ? 'Free' : 'Locked'}, Plus: ${this.freeTiers.plus ? 'Free' : 'Paid'}, Pro: ${this.freeTiers.pro ? 'Free' : 'Paid'}, Image AI: ${this.freeTiers.image ? 'Free' : 'Pro/Admin'}`
    );
    return this.getFreeTiers();
  }

  userCanUseTier(user: UserProfile, requestedTier: TierId): boolean {
    if (this.freeTiers[requestedTier]) {
      return true;
    }
    return TIER_RANK[requestedTier] <= TIER_RANK[user.tier];
  }

  getEnvAdminPasscode(): string {
    return (process.env.ADMIN_PASSCODE ?? '').trim();
  }

  getAdminStatus(): { configured: boolean; requiresSetup: boolean; source: 'env' | 'claimed' | 'none' } {
    const envPass = this.getEnvAdminPasscode();
    if (envPass.length > 0) {
      return { configured: true, requiresSetup: false, source: 'env' };
    }
    if (this.claimedAdminCred) {
      return { configured: true, requiresSetup: false, source: 'claimed' };
    }
    return { configured: false, requiresSetup: true, source: 'none' };
  }

  claimAdminPasscode(passcode: string): { ok: true } | { ok: false; error: string; status: number } {
    if (this.getEnvAdminPasscode().length > 0) {
      return { ok: false, error: 'Admin passcode is already managed by server environment configuration.', status: 409 };
    }
    if (this.claimedAdminCred) {
      return { ok: false, error: 'Admin passcode has already been claimed. Please sign in.', status: 409 };
    }
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      return { ok: false, error: 'Admin passcode must be at least 6 characters long.', status: 400 };
    }
    this.claimedAdminCred = hashPassword(passcode.trim());
    this.logAudit('admin_setup', 'admin', 'First-run admin passcode configured on server');
    return { ok: true };
  }

  verifyAdminPasscode(passcode: string): boolean {
    if (typeof passcode !== 'string' || passcode.length === 0) return false;
    const envPass = this.getEnvAdminPasscode();
    if (envPass.length > 0) {
      return constantTimeEquals(passcode.trim(), envPass);
    }
    if (!this.claimedAdminCred) {
      return false;
    }
    return verifyHash(passcode.trim(), this.claimedAdminCred.salt, this.claimedAdminCred.hash);
  }

  updateClaimedAdminPasscode(newPasscode: string): { ok: true } | { ok: false; error: string } {
    if (this.getEnvAdminPasscode().length > 0) {
      return { ok: false, error: 'Passcode is controlled by ADMIN_PASSCODE in Settings -> Secrets.' };
    }
    if (typeof newPasscode !== 'string' || newPasscode.trim().length < 6) {
      return { ok: false, error: 'New passcode must be at least 6 characters.' };
    }
    this.claimedAdminCred = hashPassword(newPasscode.trim());
    this.logAudit('admin_passcode_rotated', 'admin', 'Admin passcode rotated via console');
    return { ok: true };
  }

  createSession(opts: { userId?: string; isAdmin: boolean }): string {
    const token = crypto.randomBytes(32).toString('hex');
    this.sessions.set(token, {
      token,
      userId: opts.userId,
      isAdmin: opts.isAdmin,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
    return token;
  }

  getSession(token: string | undefined): SessionRecord | null {
    if (!token) return null;
    const rec = this.sessions.get(token);
    if (!rec) return null;
    if (Date.now() > rec.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    return rec;
  }

  revokeSession(token: string | undefined): void {
    if (token) {
      this.sessions.delete(token);
    }
  }

  registerUser(input: {
    handle: string;
    displayName: string;
    email: string;
    password: string;
  }): { ok: true; user: UserProfile; token: string } | { ok: false; error: string; status: number } {
    const agniId = normalizeAgniHandle(input.handle);
    if (!agniId) {
      return {
        ok: false,
        error: 'Agni ID handle must be 3–24 characters using letters, numbers, dots, underscores, or hyphens.',
        status: 400,
      };
    }

    const displayName = input.displayName.trim().slice(0, 80);
    if (displayName.length < 2) {
      return { ok: false, error: 'Please enter your name (at least 2 characters).', status: 400 };
    }

    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      return { ok: false, error: 'Please enter a valid email address.', status: 400 };
    }

    if (typeof input.password !== 'string' || input.password.length < 6 || input.password.length > 128) {
      return { ok: false, error: 'Password must be between 6 and 128 characters.', status: 400 };
    }

    if (this.userIdByHandle.has(agniId)) {
      return { ok: false, error: `${agniId} is already taken. Choose another handle.`, status: 409 };
    }
    if (this.userIdByEmail.has(email)) {
      return { ok: false, error: 'An Agni ID is already registered with that email address.', status: 409 };
    }

    const { salt, hash } = hashPassword(input.password);
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const stored: StoredUser = {
      id,
      agniId,
      displayName,
      email,
      passwordSalt: salt,
      passwordHash: hash,
      tier: 'balance',
      planSource: 'default',
      status: 'active',
      createdAt: now,
      queriesCount: 0,
      dailyQueries: 0,
      dailyResetDay: todayKey(),
      lastActiveAt: now,
    };

    this.usersById.set(id, stored);
    this.userIdByHandle.set(agniId, id);
    this.userIdByEmail.set(email, id);

    const token = this.createSession({ userId: id, isAdmin: false });
    this.logAudit('user_registered', agniId, `${displayName} registered (${email})`);
    return { ok: true, user: toPublicProfile(stored), token };
  }

  loginUser(identifier: string, password: string): { ok: true; user: UserProfile; token: string } | { ok: false; error: string; status: number } {
    const cleaned = identifier.trim().toLowerCase();
    let userId = this.userIdByEmail.get(cleaned);
    if (!userId) {
      const normalized = normalizeAgniHandle(cleaned);
      if (normalized) {
        userId = this.userIdByHandle.get(normalized);
      }
    }
    if (!userId) {
      return { ok: false, error: 'Invalid Agni ID or password.', status: 401 };
    }

    const user = this.usersById.get(userId);
    if (!user || !verifyHash(password, user.passwordSalt, user.passwordHash)) {
      return { ok: false, error: 'Invalid Agni ID or password.', status: 401 };
    }

    if (user.status === 'suspended') {
      return { ok: false, error: 'This Agni ID has been suspended by an administrator.', status: 403 };
    }

    user.lastActiveAt = new Date().toISOString();
    const token = this.createSession({ userId: user.id, isAdmin: false });
    this.logAudit('user_login', user.agniId, `${user.displayName} signed in`);
    return { ok: true, user: toPublicProfile(user), token };
  }

  getUserProfileById(userId: string): UserProfile | null {
    const u = this.usersById.get(userId);
    return u ? toPublicProfile(u) : null;
  }

  recordUserQuery(userId: string, requestedTier: TierId): { allowed: boolean; error?: string } {
    const user = this.usersById.get(userId);
    if (!user) return { allowed: false, error: 'User account not found.' };
    if (user.status === 'suspended') return { allowed: false, error: 'Account is suspended.' };

    const today = todayKey();
    if (user.dailyResetDay !== today) {
      user.dailyResetDay = today;
      user.dailyQueries = 0;
    }

    const effectiveRank = Math.max(TIER_RANK[user.tier], this.freeTiers[requestedTier] ? TIER_RANK[requestedTier] : 0);
    const effectiveTier: TierId = effectiveRank === 2 ? 'pro' : effectiveRank === 1 ? 'plus' : 'balance';
    const limit = TIER_DAILY_LIMITS[effectiveTier];
    if (user.dailyQueries >= limit) {
      return {
        allowed: false,
        error: `Daily limit reached for Agni ${effectiveTier === 'balance' ? 'Balance' : 'Plus'} (${limit} queries/day). Upgrade to continue.`,
      };
    }

    user.dailyQueries += 1;
    user.queriesCount += 1;
    user.lastActiveAt = new Date().toISOString();
    return { allowed: true };
  }

  upgradeUserPlan(
    userId: string,
    tier: TierId,
    billingCycle: 'monthly' | 'annual',
    cardLast4: string,
    source: 'default' | 'paid' | 'admin_free',
    actor: string
  ): UserProfile | null {
    const user = this.usersById.get(userId);
    if (!user) return null;
    user.tier = tier;
    user.planSource = source;
    user.billingCycle = billingCycle;
    if (tier === 'balance' || source === 'admin_free') {
      user.cardLast4 = undefined;
    } else if (/^\d{4}$/.test(cardLast4)) {
      user.cardLast4 = cardLast4;
    }
    user.lastActiveAt = new Date().toISOString();
    this.logAudit(
      'subscription_updated',
      actor,
      `${user.agniId} set to ${tier.toUpperCase()} (${source === 'admin_free' ? 'free via admin' : billingCycle})`
    );
    return toPublicProfile(user);
  }

  adminUpdateUser(
    userId: string,
    updates: { tier?: TierId; grantFree?: boolean; status?: 'active' | 'suspended' }
  ): UserProfile | null {
    const user = this.usersById.get(userId);
    if (!user) return null;
    if (updates.tier && ['balance', 'plus', 'pro'].includes(updates.tier)) {
      user.tier = updates.tier;
      user.planSource = updates.tier === 'balance' ? 'default' : updates.grantFree ? 'admin_free' : 'paid';
      if (updates.grantFree || updates.tier === 'balance') {
        user.cardLast4 = undefined;
      }
    }
    if (updates.status && ['active', 'suspended'].includes(updates.status)) {
      user.status = updates.status;
      if (updates.status === 'suspended') {
        for (const [token, session] of this.sessions.entries()) {
          if (session.userId === user.id) {
            this.sessions.delete(token);
          }
        }
      }
    }
    this.logAudit(
      'admin_user_update',
      'admin',
      `Updated ${user.agniId} (${user.email}) — tier: ${user.tier} (${user.planSource}), status: ${user.status}`
    );
    return toPublicProfile(user);
  }

  listUsers(): UserProfile[] {
    return Array.from(this.usersById.values())
      .map(toPublicProfile)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getAuditLog(): AuditEntry[] {
    return this.auditLog.slice(0, 40);
  }

  getAdminStats(): AdminStats {
    const tierCounts: Record<TierId, number> = { balance: 0, plus: 0, pro: 0 };
    let activeUsers = 0;
    let suspendedUsers = 0;
    let totalQueries = 0;
    let monthlyRevenueUsd = 0;

    for (const user of this.usersById.values()) {
      tierCounts[user.tier] += 1;
      totalQueries += user.queriesCount;
      if (user.status === 'active') {
        activeUsers += 1;
        if (user.planSource === 'paid' && !this.freeTiers[user.tier]) {
          monthlyRevenueUsd += TIER_MONTHLY_REVENUE[user.tier];
        }
      } else {
        suspendedUsers += 1;
      }
    }

    return {
      totalUsers: this.usersById.size,
      activeUsers,
      suspendedUsers,
      tierCounts,
      monthlyRevenueUsd,
      totalQueries,
    };
  }

  cleanupExpiredSessions(): void {
    const now = Date.now();
    for (const [k, v] of this.sessions.entries()) {
      if (now > v.expiresAt) {
        this.sessions.delete(k);
      }
    }
  }
}

export const store = new MemoryStore();
