import { useEffect, useState } from 'react';
import { ArrowLeft, Camera, Lock, LockOpen, QrCode, Trash2 } from 'lucide-react';
import type { FlickEvent, FlickGuest } from '../types';

interface DevelopingViewProps {
  event: FlickEvent;
  guest: FlickGuest;
  isHost: boolean;
  onRevealReached: () => void;
  onOpenCamera: () => void;
  onBackToEvent: () => void;
  onOpenQr: () => void;
  onOpenHostOverride: () => void;
  onDeleteEvent?: () => void;
}

function formatCountdown(msRemaining: number) {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

export function DevelopingView({
  event,
  guest,
  isHost,
  onRevealReached,
  onOpenCamera,
  onBackToEvent,
  onOpenQr,
  onOpenHostOverride,
  onDeleteEvent,
}: DevelopingViewProps) {
  const targetRevealAt = event.revealAt ?? Date.now();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= targetRevealAt) {
        onRevealReached();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [targetRevealAt, onRevealReached]);

  const remaining = Math.max(0, targetRevealAt - now);
  const countdown = formatCountdown(remaining);
  const shotsLeft = Math.max(0, event.photoLimit - guest.shotsTaken);
  const revealDateLabel = new Date(targetRevealAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const stripFrames = Array.from({ length: 10 }, (_, i) => i);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToEvent}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Event Scrapbook</span>
        </button>
      </div>

      <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 sm:p-10 space-y-8 shadow-[0_14px_40px_-20px_rgba(0,0,0,0.08)]">
        {/* Header & Illustration */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
              <Lock className="w-3.5 h-3.5 text-[#BFC0C0]" />
              <span>Darkroom Sealed · Roll {event.id}</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5] text-balance">
              Good memories take time.
            </h2>
            <p className="font-serif italic text-base text-[#777777] dark:text-[#9E9E9E]">
              Your memories are developing. {event.name} unlocks {revealDateLabel}.
            </p>
          </div>

          {/* Minimalist Monochrome Darkroom Film Developing Illustration */}
          <div className="shrink-0 flex items-center justify-center">
            <svg
              viewBox="0 0 120 88"
              className="w-28 h-20 text-[#171717] dark:text-[#F5F5F5]"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="10"
                y="18"
                width="36"
                height="56"
                rx="4"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <rect x="18" y="10" width="20" height="8" rx="2" fill="currentColor" />
              <circle cx="28" cy="46" r="10" stroke="#BFC0C0" strokeWidth="1.5" />
              <circle cx="28" cy="46" r="3" fill="currentColor" />
              <path
                d="M46 28H106V64H46"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <rect
                x="56"
                y="34"
                width="16"
                height="24"
                rx="1.5"
                stroke="#BFC0C0"
                strokeWidth="1.25"
              />
              <rect
                x="80"
                y="34"
                width="16"
                height="24"
                rx="1.5"
                stroke="#BFC0C0"
                strokeWidth="1.25"
              />
            </svg>
          </div>
        </div>

        {/* Live Countdown Grid */}
        <div className="grid grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Days', value: countdown.days },
            { label: 'Hours', value: countdown.hours },
            { label: 'Minutes', value: countdown.minutes },
            { label: 'Seconds', value: countdown.seconds },
          ].map((unit) => (
            <div
              key={unit.label}
              className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] py-4 sm:py-5 px-2 text-center"
            >
              <p className="font-mono text-2xl sm:text-4xl font-bold text-[#171717] dark:text-[#F5F5F5] tracking-tight">
                {unit.value}
              </p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] mt-1">
                {unit.label}
              </p>
            </div>
          ))}
        </div>

        {/* Animated Analog Film Strip */}
        <div className="rounded-xl bg-[#171717] text-[#FFFFFF] p-4 sm:p-5 space-y-4 overflow-hidden border border-[#2B2B2B]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium">
              <span className="font-mono font-bold">{event.totalPhotos}</span>{' '}
              {event.totalPhotos === 1 ? 'frame' : 'frames'} captured across guests so far
            </span>
            <span className="font-mono text-[#BFC0C0]">
              Your roll: {guest.shotsTaken} / {event.photoLimit} used
            </span>
          </div>

          {/* Endless Scrolling Sprocket Strip */}
          <div className="relative overflow-hidden py-1">
            <div className="flex w-[200%] animate-film-strip">
              {[0, 1].map((dup) => (
                <div key={dup} className="flex w-1/2 gap-3 pr-3">
                  {stripFrames.map((idx) => {
                    const frameNum = idx + 1;
                    const filled = frameNum <= Math.max(2, Math.min(10, event.totalPhotos));
                    return (
                      <div
                        key={`${dup}-${idx}`}
                        className={`flex-1 min-w-[68px] aspect-[3/4] rounded-md border flex flex-col items-center justify-center p-2 ${
                          filled
                            ? 'bg-[#242424] border-[#BFC0C0]/40'
                            : 'bg-[#121212] border-white/10'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5 text-[#BFC0C0]/80" />
                        <span className="font-mono text-[10px] text-[#BFC0C0]/70 mt-1.5">
                          #{frameNum}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-[#BFC0C0] leading-relaxed">
            Every photograph stays safely hidden in the darkroom until the countdown reaches zero so
            everyone stays present in the moment.
          </p>
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
          <div className="flex flex-wrap items-center gap-2.5">
            {shotsLeft > 0 && (
              <button
                type="button"
                onClick={onOpenCamera}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera ({shotsLeft} left)</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenQr}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#777777]" />
              <span>Invite Participants</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isHost && onDeleteEvent && (
              <button
                type="button"
                onClick={onDeleteEvent}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#B91C1C] dark:text-red-400 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#F5F5F5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Event</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenHostOverride}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#171717]/25 dark:border-[#F5F5F5]/25 text-[#171717] dark:text-[#F5F5F5] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#171717] hover:text-[#FFFFFF] dark:hover:bg-[#F5F5F5] dark:hover:text-[#171717] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LockOpen className="w-3.5 h-3.5" />
              <span>Host Override: Unlock Gallery Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
