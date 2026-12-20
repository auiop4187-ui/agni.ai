import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { PLAN_MAP } from '../lib/plans.ts';
import type { AdminStats, AuditEntry, FreeTierFlags, ThemeMode, TierId, UserProfile } from '../types.ts';
import { AgniLogo } from './AgniLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

interface AdminConsoleProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  adminToken: string | null;
  onAdminAuthenticated: (token: string) => void;
  onAdminLogout: () => void;
  onFreeTiersChanged: (flags: FreeTierFlags) => void;
  onBack: () => void;
  backLabel: string;
}

interface AdminPasscodeStatus {
  configured: boolean;
  requiresSetup: boolean;
  source: 'env' | 'claimed' | 'none';
}

export function AdminConsole({
  theme,
  onToggleTheme,
  adminToken,
  onAdminAuthenticated,
  onAdminLogout,
  onFreeTiersChanged,
  onBack,
  backLabel,
}: AdminConsoleProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [passcodeStatus, setPasscodeStatus] = useState<AdminPasscodeStatus | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [showConfirmPasscode, setShowConfirmPasscode] = useState(false);
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [freeTiers, setFreeTiers] = useState<FreeTierFlags>({
    balance: true,
    plus: false,
    pro: false,
    image: false,
  });
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | TierId>('all');
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeMessage, setPasscodeMessage] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch('/api/admin/status');
      const data = await res.json();
      setPasscodeStatus(data);
    } catch {
      setPasscodeStatus({ configured: false, requiresSetup: true, source: 'none' });
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const fetchOverview = useCallback(async (token: string) => {
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onAdminLogout();
        return;
      }
      const data = await res.json();
      setStats(data.stats);
      setUsers(data.users);
      setAudit(data.audit);
      if (data.freeTiers) {
        setFreeTiers(data.freeTiers);
        onFreeTiersChanged(data.freeTiers);
      }
      if (data.passcodeStatus) {
        setPasscodeStatus(data.passcodeStatus);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [onAdminLogout, onFreeTiersChanged]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (adminToken) {
      void fetchOverview(adminToken);
    }
  }, [adminToken, fetchOverview]);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcodeInput.trim().length < 6) {
      setAuthError('Passcode must be at least 6 characters.');
      return;
    }
    if (passcodeInput !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error || 'Could not save admin passcode.');
        return;
      }
      setPasscodeInput('');
      setConfirmPasscode('');
      onAdminAuthenticated(data.token);
    } catch {
      setAuthError('Network error while setting up admin console.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data?.error || 'Invalid passcode.');
        return;
      }
      setPasscodeInput('');
      onAdminAuthenticated(data.token);
    } catch {
      setAuthError('Network error while verifying passcode.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleFreeTier = async (tier: keyof FreeTierFlags) => {
    if (!adminToken) return;
    const nextValue = !freeTiers[tier];
    const res = await fetch('/api/admin/free-tiers', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ [tier]: nextValue }),
    });
    if (res.ok) {
      const data = await res.json();
      setFreeTiers(data.freeTiers);
      onFreeTiersChanged(data.freeTiers);
      if (data.stats) setStats(data.stats);
      if (data.audit) setAudit(data.audit);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    updates: { tier?: TierId; grantFree?: boolean; status?: 'active' | 'suspended' }
  ) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      void fetchOverview(adminToken);
    }
  };

  const handleRotatePasscode = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPasscodeMessage('');
    const res = await fetch('/api/admin/passcode', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ newPasscode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPasscodeMessage(data?.error || 'Unable to update passcode.');
      return;
    }
    setNewPasscode('');
    setPasscodeMessage('Admin passcode updated.');
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  // --- Locked / Setup Screen ---
  if (!adminToken) {
    return (
      <div className="relative z-10 min-h-screen flex flex-col">
        <div className="px-6 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
        </div>

        <div className="flex-1 flex items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-2xl border border-stone-200/90 dark:border-slate-800/90 bg-white/85 dark:bg-[#13171F]/80 backdrop-blur-md p-8 shadow-lg">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-xl bg-orange-50 dark:bg-orange-950/35 border border-orange-200/80 dark:border-orange-900/50 flex items-center justify-center">
                {passcodeStatus?.requiresSetup ? <AgniLogo size={24} /> : <Lock className="w-5 h-5 text-orange-600 dark:text-amber-400" />}
              </div>
              <div>
                <p className="text-xs text-stone-500 dark:text-slate-400">Restricted Access</p>
                <h1 className="font-serif text-2xl font-semibold text-stone-900 dark:text-slate-50">
                  {statusLoading
                    ? 'Checking status...'
                    : passcodeStatus?.requiresSetup
                      ? 'Set admin passcode'
                      : 'Agni Admin Console'}
                </h1>
              </div>
            </div>

            {statusLoading ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-10 bg-stone-200 dark:bg-slate-800 rounded-lg" />
                <div className="h-10 bg-stone-200 dark:bg-slate-800 rounded-lg" />
              </div>
            ) : passcodeStatus?.requiresSetup ? (
              <form onSubmit={handleSetup} className="space-y-4">
                <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                  No <span className="font-mono text-xs">ADMIN_PASSCODE</span> secret is configured yet. Create your one-time admin passcode now, or configure <span className="font-mono text-xs">ADMIN_PASSCODE</span> in Settings &rarr; Secrets.
                </p>

                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Choose admin passcode (6+ chars)"
                    autoComplete="new-password"
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50/90 dark:bg-slate-900/90 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide admin passcode' : 'Show admin passcode'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-md text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showConfirmPasscode ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Confirm admin passcode"
                    autoComplete="new-password"
                    className="w-full pl-3.5 pr-11 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50/90 dark:bg-slate-900/90 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPasscode((v) => !v)}
                    aria-label={showConfirmPasscode ? 'Hide confirm passcode' : 'Show confirm passcode'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-md text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                  >
                    {showConfirmPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {authError && (
                  <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3.5 py-2.5">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-gradient-to-r from-orange-600 to-red-600 text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {authBusy ? 'Saving...' : 'Save passcode & unlock'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                  Enter the administrator passcode to manage users, view User IDs and emails, and enable free tier access.
                </p>

                <div className="relative">
                  <KeyRound className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    required
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Admin passcode"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-20 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50/90 dark:bg-slate-900/90 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide admin passcode' : 'Show admin passcode'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-slate-300 dark:hover:text-slate-100 cursor-pointer"
                  >
                    {showPasscode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPasscode ? 'Hide' : 'Show'}</span>
                  </button>
                </div>

                {authError && (
                  <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3.5 py-2.5">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-gradient-to-r from-orange-600 to-red-600 text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {authBusy ? 'Verifying...' : 'Unlock admin console'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- Authenticated Admin Console ---
  const filteredUsers = users.filter((u) => {
    const matchesTier = tierFilter === 'all' || u.tier === tierFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.id.toLowerCase().includes(q) ||
      u.agniId.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q);
    return matchesTier && matchesSearch;
  });

  const tierControls: { id: keyof FreeTierFlags; title: string; subtitle: string; lockedLabel: string }[] = [
    { id: 'balance', title: 'Agni Balance', subtitle: 'Fast everyday all-knowledge AI mode', lockedLabel: 'Disabled' },
    { id: 'plus', title: 'Agni Plus', subtitle: 'Balanced reasoning & richer context ($9/mo when paid)', lockedLabel: 'Paid only' },
    { id: 'pro', title: 'Agni Pro', subtitle: 'Deep reasoning & high accuracy ($24/mo when paid)', lockedLabel: 'Paid only' },
    { id: 'image', title: 'Agni Imagine (Image AI)', subtitle: 'AI vector artwork & illustration studio', lockedLabel: 'Pro & Admin only' },
  ];

  return (
    <div className="relative z-10 min-h-screen text-[#1B1917] dark:text-[#F3F2EE]">
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <AgniLogo size={32} />
            <div>
              <p className="text-xs font-medium text-stone-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Admin session verified · All AI modes free for you</span>
              </p>
              <h1 className="font-serif text-3xl font-semibold text-stone-900 dark:text-slate-50">
                Agni Admin Console
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat with all AI (Free)</span>
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
            <button
              type="button"
              onClick={() => void fetchOverview(adminToken)}
              disabled={loadingOverview}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onAdminLogout}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-stone-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock</span>
            </button>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] p-5">
            <p className="text-xs text-stone-500 dark:text-slate-400">Registered users</p>
            <p className="mt-2 font-mono text-3xl font-medium text-stone-900 dark:text-slate-50 tabular-nums">
              {stats?.totalUsers ?? 0}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-slate-400 tabular-nums">
              {stats?.activeUsers ?? 0} active · {stats?.suspendedUsers ?? 0} suspended
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] p-5">
            <p className="text-xs text-stone-500 dark:text-slate-400">Plus &amp; Pro users</p>
            <p className="mt-2 font-mono text-3xl font-medium text-stone-900 dark:text-slate-50 tabular-nums">
              {(stats?.tierCounts.plus ?? 0) + (stats?.tierCounts.pro ?? 0)}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-slate-400 tabular-nums">
              {stats?.tierCounts.plus ?? 0} Plus · {stats?.tierCounts.pro ?? 0} Pro
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] p-5">
            <p className="text-xs text-stone-500 dark:text-slate-400">Paid monthly revenue</p>
            <p className="mt-2 font-mono text-3xl font-medium text-stone-900 dark:text-slate-50 tabular-nums">
              ${stats?.monthlyRevenueUsd ?? 0}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">Excludes free grants</p>
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] p-5">
            <p className="text-xs text-stone-500 dark:text-slate-400">Total questions asked</p>
            <p className="mt-2 font-mono text-3xl font-medium text-stone-900 dark:text-slate-50 tabular-nums">
              {stats?.totalQueries ?? 0}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">Across all Agni IDs</p>
          </div>
        </div>

        {/* Global Free Tier Access Controls */}
        <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] p-6">
          <div className="mb-5">
            <h2 className="font-serif text-2xl font-semibold text-stone-900 dark:text-slate-50">
              Global free tier access
            </h2>
            <p className="mt-1 text-sm text-stone-600 dark:text-slate-300">
              Enable or disable free access to Agni Balance, Agni Plus, and Agni Pro for every registered user instantly.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {tierControls.map((ctrl) => {
              const enabled = freeTiers[ctrl.id];
              return (
                <div
                  key={ctrl.id}
                  className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900/60 p-4 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-slate-100">
                        {ctrl.title}
                      </h3>
                      <span className="text-xs font-mono text-stone-600 dark:text-slate-300 whitespace-nowrap">
                        {enabled ? 'Free for all' : ctrl.lockedLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-500 dark:text-slate-400 leading-relaxed">
                      {ctrl.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleFreeTier(ctrl.id)}
                    className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                        : 'border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-stone-800 dark:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {enabled ? 'Free enabled · Turn off' : 'Enable free for all'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Registered Users Table (Shows User ID, Agni ID, Email ID, Name, Plan, Free Grants) */}
        <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-stone-900 dark:text-slate-50">
                Users, IDs &amp; email directory
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Grant free Balance, Plus, or Pro directly to any individual user below.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, ID, email"
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                />
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-slate-900">
                {(['all', 'balance', 'plus', 'pro'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTierFilter(f)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize ${
                      tierFilter === f
                        ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                        : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredUsers.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm text-stone-600 dark:text-slate-300">
                  {users.length === 0
                    ? 'No users have registered yet during this server session.'
                    : 'No users match your search or filter.'}
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900/60">
                    <th className="py-2.5 px-6 text-xs font-semibold text-stone-600 dark:text-slate-300">Name &amp; Agni ID</th>
                    <th className="py-2.5 px-4 text-xs font-semibold text-stone-600 dark:text-slate-300">User ID</th>
                    <th className="py-2.5 px-4 text-xs font-semibold text-stone-600 dark:text-slate-300">Email ID</th>
                    <th className="py-2.5 px-4 text-xs font-semibold text-stone-600 dark:text-slate-300">Current plan</th>
                    <th className="py-2.5 px-4 text-xs font-semibold text-stone-600 dark:text-slate-300">Grant free tier</th>
                    <th className="py-2.5 px-4 text-xs font-semibold text-stone-600 dark:text-slate-300 text-right">Queries</th>
                    <th className="py-2.5 px-6 text-xs font-semibold text-stone-600 dark:text-slate-300 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/80 dark:divide-slate-800/80">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-stone-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-6">
                        <p className="font-medium text-stone-900 dark:text-slate-100">{u.displayName}</p>
                        <p className="text-xs font-mono text-stone-500 dark:text-slate-400">{u.agniId}</p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-xs text-stone-600 dark:text-slate-300" title={u.id}>
                            {u.id.slice(0, 12)}...
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyId(u.id)}
                            aria-label={`Copy user ID for ${u.displayName}`}
                            className="text-stone-400 hover:text-stone-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            {copiedId === u.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700 dark:text-slate-300 font-mono">
                        {u.email}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700 dark:text-slate-300">
                        {PLAN_MAP[u.tier].name}
                        {u.planSource === 'admin_free'
                          ? ' · Free (Admin)'
                          : u.planSource === 'paid'
                            ? ' · Paid'
                            : ''}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          {(['balance', 'plus', 'pro'] as TierId[]).map((t) => {
                            const activeFree = u.tier === t && (t === 'balance' || u.planSource === 'admin_free');
                            return (
                              <button
                                key={t}
                                type="button"
                                onClick={() =>
                                  void handleUpdateUser(u.id, { tier: t, grantFree: true })
                                }
                                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer capitalize whitespace-nowrap ${
                                  activeFree
                                    ? 'bg-emerald-700 text-white'
                                    : 'border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                {t}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-stone-700 dark:text-slate-300">
                        {u.queriesCount}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateUser(u.id, {
                              status: u.status === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className="text-xs font-medium text-orange-700 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Restore'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Audit Log & Passcode Rotation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 dark:border-slate-800">
              <h2 className="font-serif text-xl font-semibold text-stone-900 dark:text-slate-50">
                Recent activity
              </h2>
            </div>
            <div className="divide-y divide-stone-200/70 dark:divide-slate-800/70 max-h-64 overflow-y-auto">
              {audit.map((entry) => (
                <div key={entry.id} className="px-6 py-3 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <p className="text-stone-800 dark:text-slate-200">{entry.detail}</p>
                    <p className="mt-0.5 text-stone-500 dark:text-slate-400 font-mono">{entry.actor}</p>
                  </div>
                  <span className="font-mono text-stone-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#13171F] p-6 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-stone-900 dark:text-slate-50">
              Passcode security
            </h2>
            <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
              {passcodeStatus?.source === 'env'
                ? 'Controlled by ADMIN_PASSCODE in Settings -> Secrets.'
                : 'Using a first-run server-hashed passcode. Set ADMIN_PASSCODE in Settings -> Secrets before sharing.'}
            </p>

            {passcodeStatus?.source !== 'env' && (
              <form onSubmit={handleRotatePasscode} className="space-y-3 pt-1">
                <div className="relative">
                  <input
                    type={showNewPasscode ? 'text' : 'password'}
                    minLength={6}
                    required
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder="New passcode (6+ chars)"
                    className="w-full pl-3 pr-16 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPasscode((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-stone-600 dark:text-slate-300 cursor-pointer"
                  >
                    {showNewPasscode ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showNewPasscode ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-stone-800 dark:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Update passcode
                </button>
                {passcodeMessage && (
                  <p className="text-xs text-stone-600 dark:text-slate-300">{passcodeMessage}</p>
                )}
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
