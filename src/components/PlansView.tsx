import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { PLANS } from '../lib/plans.ts';
import type { FreeTierFlags, TierId, UserProfile } from '../types.ts';

interface PlansViewProps {
  user: UserProfile | null;
  freeTiers: FreeTierFlags;
  onSelectPlan: (tier: TierId, billingCycle: 'monthly' | 'annual') => void;
  onBackToChat: () => void;
}

export function PlansView({ user, freeTiers, onSelectPlan, onBackToChat }: PlansViewProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 lg:py-12">
      <button
        type="button"
        onClick={onBackToChat}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 dark:text-slate-300 hover:text-stone-900 dark:hover:text-slate-50 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to chat</span>
      </button>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-slate-400 mb-2">
            Agni Modes · Live Access Status
          </p>
          <h1 className="font-serif text-3xl lg:text-4xl font-semibold text-stone-900 dark:text-slate-50">
            Choose your Agni tier
          </h1>
          <p className="mt-2 text-sm text-stone-600 dark:text-slate-300 max-w-xl leading-relaxed">
            Switch between Balance, Plus, and Pro reasoning depths. When an administrator enables free access for a tier, it unlocks immediately for your account.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-200/70 dark:bg-slate-900 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              billingCycle === 'monthly'
                ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              billingCycle === 'annual'
                ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
            }`}
          >
            Annual (Save 20%)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {PLANS.map((plan) => {
          const isUnlockedGlobally = freeTiers[plan.id];
          const isCurrent = user?.tier === plan.id;
          const regularPrice = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
          const displayPrice = isUnlockedGlobally ? 0 : regularPrice;
          const isPro = plan.id === 'pro';

          return (
            <div
              key={plan.id}
              className={`flex flex-col rounded-xl p-6 border ${
                isPro
                  ? 'border-orange-400/70 dark:border-amber-500/50 bg-white dark:bg-[#141821]'
                  : 'border-stone-200 dark:border-slate-800 bg-white dark:bg-[#12151C]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-serif text-2xl font-semibold text-stone-900 dark:text-slate-50">
                  {plan.name}
                </h2>
                <span className="text-xs font-mono text-stone-500 dark:text-slate-400 tabular-nums">
                  {plan.dailyLimitLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">{plan.audience}</p>
              <p className="mt-3 text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                {plan.tagline}
              </p>

              <div className="mt-6 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-medium text-stone-900 dark:text-slate-50 tabular-nums">
                  ${displayPrice}
                </span>
                <span className="text-xs text-stone-500 dark:text-slate-400">
                  {isUnlockedGlobally && plan.id !== 'balance'
                    ? 'free (enabled by admin)'
                    : displayPrice === 0
                      ? 'free'
                      : billingCycle === 'annual'
                        ? '/ mo, billed yearly'
                        : '/ mo'}
                </span>
              </div>

              <div className="mt-5 rounded-lg border border-stone-200/80 dark:border-slate-800/80 bg-stone-50/70 dark:bg-slate-900/60 divide-y divide-stone-200/70 dark:divide-slate-800/70 text-xs">
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-stone-500 dark:text-slate-400">Thinking depth</span>
                  <span className="font-medium text-stone-900 dark:text-slate-100 text-right">
                    {plan.thinkingLabel}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-stone-500 dark:text-slate-400">Accuracy check</span>
                  <span className="font-medium text-orange-700 dark:text-amber-400 text-right">
                    {plan.accuracyLabel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan(plan.id, billingCycle)}
                disabled={isCurrent}
                className={`mt-5 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                  isCurrent
                    ? 'bg-stone-200 dark:bg-slate-800 text-stone-700 dark:text-slate-300'
                    : isPro
                      ? 'bg-gradient-to-r from-orange-600 to-red-600 text-white hover:opacity-90'
                      : 'border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800'
                }`}
              >
                {isCurrent
                  ? 'Active plan'
                  : isUnlockedGlobally
                    ? `Switch to ${plan.name} (Free)`
                    : `Upgrade to ${plan.name}`}
              </button>

              <ul className="mt-6 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-2.5 text-sm text-stone-700 dark:text-slate-300 flex-1">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-orange-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
