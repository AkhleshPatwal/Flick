import { useState, type FormEvent } from 'react';
import { ArrowLeft, Camera, Images, MapPin } from 'lucide-react';
import { DEFAULT_EVENT_COVER } from '../lib/editorialCovers';
import { joinEventAsGuest } from '../lib/eventService';
import { getStoredGuestName, setStoredGuestName } from '../lib/storageLocal';
import { VALIDATION_LIMITS, type FlickEvent, type FlickGuest } from '../types';

interface GuestJoinScreenProps {
  event: FlickEvent;
  currentUid: string;
  defaultName?: string;
  defaultAvatarUrl?: string;
  onJoined: (guest: FlickGuest, prewarmedStream?: MediaStream | null) => void;
  onBackHome: () => void;
}

export function GuestJoinScreen({
  event,
  currentUid,
  defaultName,
  defaultAvatarUrl,
  onJoined,
  onBackHome,
}: GuestJoinScreenProps) {
  const [displayName, setDisplayName] = useState(
    () => defaultName || getStoredGuestName() || '',
  );
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const isRevealed =
    event.isUnlocked || (typeof event.revealAt === 'number' && Date.now() >= event.revealAt);
  const formattedDate = new Date(`${event.eventDate}T12:00:00`).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const coverSrc = event.coverImageUrl || DEFAULT_EVENT_COVER;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = displayName.trim();
    if (!cleanName) {
      setError('Please enter your name so your exposures are credited to you.');
      return;
    }

    setJoining(true);
    let prewarmedStream: MediaStream | null = null;
    try {
      // Trigger the browser camera permission prompt directly within the tap/submit gesture
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          prewarmedStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920 },
              height: { ideal: 1440 },
            },
            audio: false,
          });
        } catch {
          // Keep onboarding unblocked; CameraViewfinder will surface an interactive Allow Camera prompt
          prewarmedStream = null;
        }
      }

      const guest = await joinEventAsGuest(
        event.id,
        currentUid,
        cleanName,
        defaultAvatarUrl,
      );
      setStoredGuestName(cleanName);
      onJoined(guest, prewarmedStream);
    } catch (err) {
      if (prewarmedStream) {
        prewarmedStream.getTracks().forEach((track) => track.stop());
      }
      setError(err instanceof Error ? err.message : 'Unable to join this event.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto space-y-6 py-4">
      <button
        type="button"
        onClick={onBackHome}
        className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] overflow-hidden shadow-[0_12px_36px_-16px_rgba(0,0,0,0.12)]">
        {/* Editorial Cover Frame */}
        <div className="relative aspect-[16/9] w-full bg-[#F5F5F5] dark:bg-[#1E1E1E] overflow-hidden">
          <img
            src={coverSrc}
            alt={`${event.name} cover`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover grayscale"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171717]/80 via-[#171717]/25 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 text-[#FFFFFF] space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#BFC0C0]">
              Roll {event.id} · {event.photoLimit} Exposures
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
              {event.name}
            </h1>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#777777] dark:text-[#9E9E9E]">
              <span>{formattedDate}</span>
              {event.location && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#BFC0C0]" />
                    {event.location}
                  </span>
                </>
              )}
            </div>
            {event.description && (
              <p className="font-serif italic text-sm text-[#777777] dark:text-[#9E9E9E] leading-relaxed">
                “{event.description}”
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="guest-name-input"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                Your Name (Credit on Prints)
              </label>
              <input
                id="guest-name-input"
                type="text"
                maxLength={VALIDATION_LIMITS.GUEST_NAME_MAX}
                autoFocus
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Maya Patel"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-sm placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
              />
              <p className="text-xs text-[#777777] dark:text-[#9E9E9E]">
                {event.revealAt
                  ? 'Zero signup needed. Your exposures stay sealed until the event reveal time.'
                  : 'Zero signup needed. Your name appears beneath each frame you capture.'}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={joining}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isRevealed ? <Images className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              <span>
                {joining
                  ? 'Loading Camera Roll...'
                  : isRevealed
                    ? 'Enter Scrapbook & Camera'
                    : 'Open Disposable Camera'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
