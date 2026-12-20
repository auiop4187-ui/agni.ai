import { useCallback, useEffect, useState } from 'react';
import { AdminConsole } from './components/AdminConsole.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { ChatWorkspace } from './components/ChatWorkspace.tsx';
import { CheckoutModal } from './components/CheckoutModal.tsx';
import { InteractiveBackground } from './components/InteractiveBackground.tsx';
import { PlansView } from './components/PlansView.tsx';
import type { AppView, ChatThread, FreeTierFlags, ThemeMode, TierId, UserProfile } from './types.ts';

const THREADS_STORAGE_KEY = 'agni-chat-threads-v2';
const THEME_STORAGE_KEY = 'agni-theme';
const MOTION_STORAGE_KEY = 'agni-motion';

function createBlankThread(tier: TierId = 'balance'): ChatThread {
  return {
    id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New chat',
    tier,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadInitialThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return [createBlankThread()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 30);
    }
  } catch {
    // ignore corrupt storage
  }
  return [createBlankThread()];
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });

  const [motionEnabled, setMotionEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(MOTION_STORAGE_KEY);
      if (saved === 'off') return false;
    } catch {
      // ignore
    }
    return true;
  });

  const [view, setView] = useState<AppView>('chat');

  // Session tokens live strictly in React memory (never localStorage/sessionStorage).
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [freeTiers, setFreeTiers] = useState<FreeTierFlags>({
    balance: true,
    plus: false,
    pro: false,
    image: false,
  });

  const [checkoutTarget, setCheckoutTarget] = useState<{
    tier: TierId;
    billingCycle: 'monthly' | 'annual';
  } | null>(null);

  const [initialThreads] = useState<ChatThread[]>(loadInitialThreads);
  const [threads, setThreads] = useState<ChatThread[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string>(initialThreads[0].id);
  const [selectedTier, setSelectedTier] = useState<TierId>('balance');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(MOTION_STORAGE_KEY, motionEnabled ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, [motionEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [threads]);

  useEffect(() => {
    fetch('/api/config/tiers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.freeTiers) {
          setFreeTiers(data.freeTiers);
        }
      })
      .catch(() => {
        // keep defaults
      });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleMotion = useCallback(() => {
    setMotionEnabled((prev) => !prev);
  }, []);

  const handleAuthenticated = useCallback(
    (profile: UserProfile, token: string, serverFreeTiers?: FreeTierFlags) => {
      setUser(profile);
      setAuthToken(token);
      setSelectedTier(profile.tier);
      if (serverFreeTiers) {
        setFreeTiers(serverFreeTiers);
      }
      setView('chat');
    },
    []
  );

  const handleLogout = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // ignore
      }
    }
    setUser(null);
    setAuthToken(null);
    setSelectedTier('balance');
    setView('chat');
  }, [authToken]);

  const handleAdminLogout = useCallback(async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // ignore
      }
    }
    setAdminToken(null);
  }, [adminToken]);

  const refreshProfile = useCallback(async () => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        if (data.freeTiers) {
          setFreeTiers(data.freeTiers);
        }
      }
    } catch {
      // ignore
    }
  }, [authToken]);

  const handleNewThread = useCallback(() => {
    const fresh = createBlankThread(selectedTier);
    setThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
  }, [selectedTier]);

  const handleDeleteThread = useCallback(
    (id: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (next.length === 0) {
          const fresh = createBlankThread(selectedTier);
          setActiveThreadId(fresh.id);
          return [fresh];
        }
        if (activeThreadId === id) {
          setActiveThreadId(next[0].id);
        }
        return next;
      });
    },
    [activeThreadId, selectedTier]
  );

  const handleUpdateThread = useCallback(
    (threadId: string, updater: (t: ChatThread) => ChatThread) => {
      setThreads((prev) => prev.map((t) => (t.id === threadId ? updater(t) : t)));
    },
    []
  );

  const handleSelectPlan = useCallback(
    (tier: TierId, billingCycle: 'monthly' | 'annual') => {
      if (!user || !authToken) return;
      if (user.tier === tier) return;
      setCheckoutTarget({ tier, billingCycle });
    },
    [user, authToken]
  );

  const isAllowedInChat = Boolean(user && authToken) || Boolean(adminToken);

  return (
    <div className="relative min-h-screen bg-[#F8F7F4] dark:bg-[#0B0D12] text-[#1B1917] dark:text-[#F3F2EE]">
      {/* Interactive Ember Constellation Canvas Background */}
      <InteractiveBackground theme={theme} enabled={motionEnabled} />

      {view === 'admin' ? (
        <AdminConsole
          theme={theme}
          onToggleTheme={toggleTheme}
          adminToken={adminToken}
          onAdminAuthenticated={setAdminToken}
          onAdminLogout={() => void handleAdminLogout()}
          onFreeTiersChanged={setFreeTiers}
          onBack={() => setView('chat')}
          backLabel={isAllowedInChat ? 'Back to chat' : 'Back to sign in'}
        />
      ) : !isAllowedInChat ? (
        <AuthGate
          theme={theme}
          onToggleTheme={toggleTheme}
          freeTiers={freeTiers}
          onAuthenticated={handleAuthenticated}
          onOpenAdmin={() => setView('admin')}
        />
      ) : view === 'plans' ? (
        <div className="relative z-10 min-h-screen">
          <PlansView
            user={user}
            freeTiers={freeTiers}
            onSelectPlan={handleSelectPlan}
            onBackToChat={() => setView('chat')}
          />
          {checkoutTarget && user && authToken && (
            <CheckoutModal
              tier={checkoutTarget.tier}
              billingCycle={checkoutTarget.billingCycle}
              freeTiers={freeTiers}
              authToken={authToken}
              user={user}
              onClose={() => setCheckoutTarget(null)}
              onSuccess={(updated) => {
                setUser(updated);
                setSelectedTier(updated.tier);
              }}
            />
          )}
        </div>
      ) : (
        <>
          <ChatWorkspace
            theme={theme}
            onToggleTheme={toggleTheme}
            motionEnabled={motionEnabled}
            onToggleMotion={toggleMotion}
            user={user}
            freeTiers={freeTiers}
            authToken={authToken}
            adminToken={adminToken}
            threads={threads}
            activeThreadId={activeThreadId}
            selectedTier={selectedTier}
            onSelectTier={setSelectedTier}
            onSelectThread={setActiveThreadId}
            onNewThread={handleNewThread}
            onDeleteThread={handleDeleteThread}
            onUpdateThread={handleUpdateThread}
            onOpenPlans={() => setView('plans')}
            onOpenAdmin={() => setView('admin')}
            onLogout={() => {
              if (user) {
                void handleLogout();
              } else {
                void handleAdminLogout();
              }
            }}
            onRefreshProfile={() => void refreshProfile()}
          />

          {checkoutTarget && user && authToken && (
            <CheckoutModal
              tier={checkoutTarget.tier}
              billingCycle={checkoutTarget.billingCycle}
              freeTiers={freeTiers}
              authToken={authToken}
              user={user}
              onClose={() => setCheckoutTarget(null)}
              onSuccess={(updated) => {
                setUser(updated);
                setSelectedTier(updated.tier);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
