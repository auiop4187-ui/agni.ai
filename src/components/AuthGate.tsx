import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Shield } from 'lucide-react';
import type { FreeTierFlags, ThemeMode, UserProfile } from '../types.ts';
import { AgniLogo } from './AgniLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

interface AuthGateProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  freeTiers: FreeTierFlags;
  onAuthenticated: (user: UserProfile, token: string, freeTiers?: FreeTierFlags) => void;
  onOpenAdmin: () => void;
}

export function AuthGate({
  theme,
  onToggleTheme,
  freeTiers,
  onAuthenticated,
  onOpenAdmin,
}: AuthGateProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'register'
          ? { handle, displayName, email, password }
          : { identifier, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Authentication failed. Please check your details.');
        return;
      }
      onAuthenticated(data.user, data.token, data.freeTiers);
    } catch {
      setError('Unable to reach the Agni server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const freeLabels = [
    freeTiers.balance ? 'Agni Balance' : null,
    freeTiers.plus ? 'Agni Plus' : null,
    freeTiers.pro ? 'Agni Pro' : null,
  ].filter(Boolean);

  return (
    <div className="relative z-10 min-h-screen flex flex-col text-[#1B1917] dark:text-[#F3F2EE]">
      {/* Minimal top strip */}
      <div className="w-full px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <AgniLogo size={28} />
          <span className="font-serif text-2xl font-semibold tracking-tight text-stone-900 dark:text-slate-50">
            Agni
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-stone-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400" />
            <span>Admin</span>
          </button>
        </div>
      </div>

      {/* Centered Registration / Sign-In Card */}
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-stone-200/90 dark:border-slate-800/90 bg-white/85 dark:bg-[#13171F]/80 backdrop-blur-md p-6 sm:p-8 shadow-lg">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-orange-50 dark:bg-orange-950/35 border border-orange-200/80 dark:border-orange-900/50 flex items-center justify-center mb-4">
              <AgniLogo size={36} />
            </div>
            <h1 className="font-serif text-3xl font-semibold text-stone-900 dark:text-slate-50">
              {mode === 'register' ? 'Register your Agni ID' : 'Welcome back to Agni'}
            </h1>
            <p className="mt-1.5 text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
              Sign in to chat with Agni — where all knowledge meets.
            </p>
            {freeLabels.length > 0 && (
              <p className="mt-2 text-xs text-stone-500 dark:text-slate-400">
                Free access: {freeLabels.join(' · ')}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-100 dark:bg-slate-900 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
              }`}
            >
              Register Agni ID
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                  : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
              }`}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <>
                <div>
                  <label htmlFor="gate-name" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Your name
                  </label>
                  <input
                    id="gate-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Arjun Sharma"
                    autoComplete="name"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                </div>

                <div>
                  <label htmlFor="gate-handle" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Choose Agni ID
                  </label>
                  <div className="flex rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 focus-within:ring-2 focus-within:ring-orange-600 dark:focus-within:ring-amber-400 overflow-hidden">
                    <input
                      id="gate-handle"
                      type="text"
                      required
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="arjun"
                      autoComplete="username"
                      className="flex-1 px-3.5 py-2.5 text-sm bg-transparent text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none min-w-0"
                    />
                    <span className="inline-flex items-center px-3 text-xs font-mono text-stone-500 dark:text-slate-400 border-l border-stone-200 dark:border-slate-800 bg-stone-100 dark:bg-slate-800/70">
                      @agni.id
                    </span>
                  </div>
                </div>

                <div>
                  <label htmlFor="gate-email" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                    Email address
                  </label>
                  <input
                    id="gate-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="gate-identifier" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                  Agni ID or email
                </label>
                <input
                  id="gate-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="arjun@agni.id"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                />
              </div>
            )}

            <div>
              <label htmlFor="gate-password" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="gate-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  className="w-full pl-3.5 pr-11 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50/90 dark:bg-slate-900/90 text-stone-900 dark:text-slate-100 placeholder:text-stone-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-md text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white disabled:opacity-60 transition-all cursor-pointer"
            >
              {submitting
                ? 'Opening Agni...'
                : mode === 'register'
                  ? 'Register & enter Agni'
                  : 'Sign in & start chatting'}
            </button>
          </form>
        </div>
      </div>

      <p className="pb-6 text-center text-xs text-stone-500 dark:text-slate-500">
        Agni · Where all knowledge meets · Passwords are hashed on the server
      </p>
    </div>
  );
}
