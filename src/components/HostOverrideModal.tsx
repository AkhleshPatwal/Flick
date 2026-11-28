import { useState, type FormEvent } from 'react';
import { LockOpen, ShieldAlert, X } from 'lucide-react';
import { unlockEventWithPin } from '../lib/eventService';

interface HostOverrideModalProps {
  eventId: string;
  eventName: string;
  currentUid: string;
  onClose: () => void;
  onUnlocked: () => void;
}

export function HostOverrideModal({
  eventId,
  eventName,
  currentUid,
  onClose,
  onUnlocked,
}: HostOverrideModalProps) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[0-9]{4}$/.test(pin.trim())) {
      setError('Enter the 4-digit numeric Host PIN.');
      return;
    }

    setSubmitting(true);
    try {
      await unlockEventWithPin(eventId, pin.trim(), currentUid);
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock gallery.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#171717]/65 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="host-override-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
              Authorization
            </p>
            <h2
              id="host-override-title"
              className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5]"
            >
              Host Override
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Host Override modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="flex items-start gap-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] p-4">
            <ShieldAlert className="w-5 h-5 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
            <p className="text-xs text-[#777777] dark:text-[#9E9E9E] leading-relaxed">
              Unlocking <span className="font-semibold text-[#171717] dark:text-[#F5F5F5]">{eventName}</span>{' '}
              reveals all captured guest exposures immediately on every device. This action is permanent.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="host-pin-input"
              className="block text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
            >
              4-Digit Host PIN
            </label>
            <input
              id="host-pin-input"
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#F5F5F5] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-center font-mono text-2xl tracking-[0.45em] text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5F5F5] dark:bg-[#222222] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium hover:bg-[#EAEAEA] dark:hover:bg-[#2B2B2B] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || pin.length !== 4}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <LockOpen className="w-4 h-4" />
              <span>{submitting ? 'Unlocking...' : 'Unlock Now'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
