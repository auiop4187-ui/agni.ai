import { useState, type FormEvent } from 'react';
import { CreditCard, X } from 'lucide-react';
import { PLAN_MAP } from '../lib/plans.ts';
import type { FreeTierFlags, TierId, UserProfile } from '../types.ts';

interface CheckoutModalProps {
  tier: TierId;
  billingCycle: 'monthly' | 'annual';
  freeTiers: FreeTierFlags;
  authToken: string;
  user: UserProfile;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}

export function CheckoutModal({
  tier,
  billingCycle,
  freeTiers,
  authToken,
  user,
  onClose,
  onSuccess,
}: CheckoutModalProps) {
  const plan = PLAN_MAP[tier];
  const isFreeNow = tier === 'balance' || freeTiers[tier];
  const pricePerMonth = isFreeNow ? 0 : billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
  const totalToday = isFreeNow ? 0 : billingCycle === 'annual' ? pricePerMonth * 12 : pricePerMonth;

  const [cardholderName, setCardholderName] = useState(user.displayName);
  const [cardLast4, setCardLast4] = useState('4242');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          tier,
          billingCycle,
          cardholderName: isFreeNow ? user.displayName : cardholderName,
          cardLast4: isFreeNow ? '' : cardLast4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not update subscription.');
        return;
      }
      onSuccess(data.user);
      onClose();
    } catch {
      setError('Connection error during checkout. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agni-checkout-title"
    >
      <div className="w-full max-w-md rounded-xl border border-stone-200 dark:border-slate-800 bg-[#F8F7F4] dark:bg-[#14171D] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              {isFreeNow ? 'Activate free tier' : 'Test checkout'}
            </p>
            <h2
              id="agni-checkout-title"
              className="font-serif text-2xl font-semibold text-stone-900 dark:text-slate-50"
            >
              {plan.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-stone-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-sm font-medium text-stone-900 dark:text-slate-100">
                {plan.name}
              </span>
              <span className="font-mono text-sm font-medium text-stone-900 dark:text-slate-100 tabular-nums">
                {isFreeNow ? 'Free' : `$${pricePerMonth}/mo`}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4 text-xs text-stone-500 dark:text-slate-400">
              <span>Account</span>
              <span className="font-mono">{user.agniId}</span>
            </div>
            <div className="pt-2 border-t border-stone-200 dark:border-slate-800 flex items-baseline justify-between gap-4">
              <span className="text-xs font-medium text-stone-700 dark:text-slate-300">
                Due today
              </span>
              <span className="font-mono text-base font-semibold text-stone-900 dark:text-slate-50 tabular-nums">
                ${totalToday}.00
              </span>
            </div>
          </div>

          {!isFreeNow ? (
            <>
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                  Cardholder name
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                />
              </div>

              <div>
                <label htmlFor="checkout-last4" className="block text-xs font-medium text-stone-700 dark:text-slate-300 mb-1.5">
                  Test card last 4 digits
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="checkout-last4"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    required
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4242"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600 dark:focus:ring-amber-400"
                  />
                </div>
              </div>

              <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed bg-stone-100 dark:bg-slate-900/70 rounded-lg px-3.5 py-2.5 border border-stone-200 dark:border-slate-800">
                Preview billing mode: enter any 4 digits to simulate subscribing. No real card details are collected and no charge occurs.
              </p>
            </>
          ) : (
            <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed bg-orange-50 dark:bg-orange-950/30 rounded-lg px-3.5 py-2.5 border border-orange-200/80 dark:border-orange-900/50">
              {tier === 'balance'
                ? 'Agni Balance is free for every registered Agni ID.'
                : `Your administrator has enabled free access to ${plan.name}. No payment is required.`}
            </p>
          )}

          {error && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-gradient-to-r from-orange-600 to-red-600 text-white hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {submitting
              ? 'Updating plan...'
              : isFreeNow
                ? `Enable ${plan.name} free`
                : `Activate ${plan.name}`}
          </button>
        </form>
      </div>
    </div>
  );
}
