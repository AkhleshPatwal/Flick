import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Camera,
  Clock,
  Hash,
  Images,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { DEFAULT_EVENT_COVER, EDITORIAL_COVER_PRESETS } from '../lib/editorialCovers';
import { getEventByCode } from '../lib/eventService';
import { extractEventCode, removeRecentEvent } from '../lib/storageLocal';
import {
  VALIDATION_LIMITS,
  type FlickEvent,
  type FlickPhoto,
  type RecentEventEntry,
} from '../types';

interface HomeDashboardProps {
  events: FlickEvent[];
  recentEntries: RecentEventEntry[];
  recentPhotos: FlickPhoto[];
  loadingEvents: boolean;
  onCreateNew: () => void;
  onOpenEvent: (event: FlickEvent) => void;
  onJoinEvent?: (event: FlickEvent) => void;
  onOpenGallery: () => void;
  onRefreshRecent: () => void;
}

function formatEventDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatRevealTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function HomeDashboard({
  events,
  recentEntries,
  recentPhotos,
  loadingEvents,
  onCreateNew,
  onOpenEvent,
  onJoinEvent,
  onOpenGallery,
  onRefreshRecent,
}: HomeDashboardProps) {
  const [joinInput, setJoinInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const now = Date.now();
  const extractedCode = extractEventCode(joinInput);

  const upcomingReveals = events.filter(
    (ev) => !ev.isUnlocked && typeof ev.revealAt === 'number' && ev.revealAt > now,
  );
  const activeEvents = events;

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError('');
    if (!VALIDATION_LIMITS.EVENT_ID_PATTERN.test(extractedCode)) {
      setJoinError('Enter a valid 6-character event code or paste an invite link.');
      return;
    }

    setJoining(true);
    try {
      const found = await getEventByCode(extractedCode);
      if (!found) {
        setJoinError('No event camera roll found for that code or invite link.');
        return;
      }
      setJoinInput('');
      if (onJoinEvent) {
        onJoinEvent(found);
      } else {
        onOpenEvent(found);
      }
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to locate event.');
    } finally {
      setJoining(false);
    }
  };

  const handleOpenRecentCode = async (code: string) => {
    setJoinError('');
    setJoining(true);
    try {
      const found = await getEventByCode(code);
      if (!found) {
        removeRecentEvent(code);
        onRefreshRecent();
        return;
      }
      onOpenEvent(found);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-12">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-10 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#777777] dark:text-[#9E9E9E]">
              Editorial Disposable Camera · Shared Scrapbook
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl xl:text-[54px] leading-[1.06] font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5] text-balance">
              Your memories, beautifully unfiltered.
            </h1>
            <p className="font-serif italic text-lg sm:text-xl text-[#777777] dark:text-[#9E9E9E]">
              Every moment deserves a frame.
            </p>
          </div>

          {/* Primary Actions: Create New Camera + Join an Event */}
          <div className="space-y-4 max-w-xl">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onCreateNew}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Camera</span>
              </button>

              {recentPhotos.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Images className="w-4 h-4 text-[#777777]" />
                  <span>Browse Gallery</span>
                </button>
              )}
            </div>

            <form
              onSubmit={handleJoinSubmit}
              className="rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <div className="flex items-center gap-2.5 flex-1 px-2">
                <Hash className="w-4 h-4 text-[#BFC0C0] shrink-0" />
                <input
                  type="text"
                  aria-label="Join an event with code or link"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="Join an Event · enter code or paste QR link"
                  className="w-full min-h-[40px] bg-transparent font-mono text-xs sm:text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:font-sans placeholder:text-[#777777] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={joining || !VALIDATION_LIMITS.EVENT_ID_PATTERN.test(extractedCode)}
                className="min-h-[42px] px-5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2E2E] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{joining ? 'Locating...' : 'Join an Event'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            {joinError && (
              <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
                {joinError}
              </p>
            )}
          </div>
        </div>

        {/* Right Editorial Analog Composition (Pure Visual Framing) */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-3.5 min-h-[260px]">
          <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-2 pb-4 shadow-[0_12px_30px_-16px_rgba(0,0,0,0.12)] flex flex-col">
            <div className="flex-1 rounded-md overflow-hidden bg-[#F5F5F5]">
              <img
                src={EDITORIAL_COVER_PRESETS[3].url}
                alt="35mm camera and blank instant prints"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover grayscale"
              />
            </div>
            <p className="font-serif italic text-xs text-[#777777] dark:text-[#9E9E9E] pt-2.5 px-1">
              35mm Roll · Unfiltered
            </p>
          </div>

          <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-2 pb-4 shadow-[0_12px_30px_-16px_rgba(0,0,0,0.12)] flex flex-col translate-y-2 sm:translate-y-4">
            <div className="flex-1 rounded-md overflow-hidden bg-[#F5F5F5]">
              <img
                src={EDITORIAL_COVER_PRESETS[0].url}
                alt="Evening celebration table in monochrome"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover grayscale"
              />
            </div>
            <p className="font-serif italic text-xs text-[#777777] dark:text-[#9E9E9E] pt-2.5 px-1">
              Shared Gatherings
            </p>
          </div>
        </div>
      </section>

      {/* Active Events (Pinterest-inspired staggered card arrangement) */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
              Your Camera Rolls
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Active Events
            </h2>
          </div>
          {activeEvents.length > 0 && (
            <span className="font-mono text-xs text-[#777777] dark:text-[#9E9E9E]">
              {activeEvents.length} {activeEvents.length === 1 ? 'roll' : 'rolls'}
            </span>
          )}
        </div>

        {loadingEvents ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 space-y-3 animate-pulse"
              >
                <div className="aspect-[4/3] rounded-lg bg-[#EFEFEF] dark:bg-[#222222]" />
                <div className="h-5 w-2/3 bg-[#EFEFEF] dark:bg-[#222222] rounded" />
                <div className="h-3.5 w-1/2 bg-[#EFEFEF] dark:bg-[#222222] rounded" />
              </div>
            ))}
          </div>
        ) : activeEvents.length === 0 ? (
          <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-10 sm:p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center text-[#777777] mx-auto">
              <Camera className="w-5 h-5" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="font-serif text-2xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
                No active camera rolls yet
              </h3>
              <p className="text-sm text-[#777777] dark:text-[#9E9E9E]">
                Create a new camera for your wedding, trip, or gathering—or enter a 6-character join
                code above to start shooting.
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#2E2E2E] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Camera</span>
            </button>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 gap-5 space-y-5">
            {activeEvents.map((ev, index) => {
              const revealed =
                ev.isUnlocked || (typeof ev.revealAt === 'number' && now >= ev.revealAt);
              const statusLabel = revealed
                ? ev.revealAt
                  ? 'Revealed'
                  : 'Live Gallery'
                : 'Developing';
              const coverSrc = ev.coverImageUrl || DEFAULT_EVENT_COVER;
              const aspectClass =
                index % 3 === 1 ? 'aspect-[3/4]' : index % 3 === 2 ? 'aspect-square' : 'aspect-[4/3]';

              return (
                <article
                  key={ev.id}
                  className="break-inside-avoid rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 pb-4 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-18px_rgba(0,0,0,0.16)] transition-all duration-200 group"
                >
                  <button
                    type="button"
                    onClick={() => onOpenEvent(ev)}
                    className="w-full text-left space-y-3.5 cursor-pointer block"
                  >
                    <div
                      className={`relative w-full ${aspectClass} rounded-lg overflow-hidden bg-[#F5F5F5] dark:bg-[#1E1E1E]`}
                    >
                      <img
                        src={coverSrc}
                        alt={ev.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover grayscale group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#171717]/75 via-transparent to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[#FFFFFF] text-[11px] font-mono">
                        <span>{statusLabel}</span>
                        <span>{ev.id}</span>
                      </div>
                    </div>

                    <div className="px-1 space-y-1.5">
                      <p className="text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]">
                        {formatEventDate(ev.eventDate)}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </p>
                      <h3 className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5] group-hover:underline">
                        {ev.name}
                      </h3>
                      <p className="text-xs text-[#777777] dark:text-[#9E9E9E] font-mono">
                        {ev.totalPhotos} captured · {ev.photoLimit} exp / guest
                        {ev.maxParticipants ? ` · max ${ev.maxParticipants} guests` : ''}
                      </p>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Photo Reveals */}
      {upcomingReveals.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
              In the Darkroom
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Upcoming Photo Reveals
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingReveals.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onOpenEvent(ev)}
                className="rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-5 flex items-center justify-between gap-4 text-left hover:bg-[#F5F5F5] dark:hover:bg-[#1E1E1E] transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]">
                    <Lock className="w-3.5 h-3.5 text-[#BFC0C0]" />
                    <span>Unlocks {ev.revealAt ? formatRevealTime(ev.revealAt) : ''}</span>
                  </div>
                  <p className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                    {ev.name}
                  </p>
                  <p className="font-mono text-xs text-[#777777] dark:text-[#9E9E9E]">
                    {ev.totalPhotos} frames developing · Roll {ev.id}
                  </p>
                </div>
                <Clock className="w-5 h-5 text-[#BFC0C0] shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recently Captured Memories */}
      {recentPhotos.length > 0 && (
        <section className="space-y-5 pt-4 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
                Developed Frames
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Recently Captured Memories
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenGallery}
              className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5] hover:underline cursor-pointer"
            >
              Open Full Masonry →
            </button>
          </div>

          <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
            {recentPhotos.slice(0, 8).map((photo) => (
              <button
                key={`${photo.eventId}:${photo.id}`}
                type="button"
                onClick={onOpenGallery}
                className="break-inside-avoid w-full text-left rounded-xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-2 pb-3 shadow-[0_8px_24px_-14px_rgba(0,0,0,0.1)] hover:-translate-y-0.5 transition-transform cursor-pointer block group"
              >
                <div className="rounded overflow-hidden bg-[#F5F5F5]">
                  <img
                    src={photo.imageUrl}
                    alt={photo.caption || `Frame by ${photo.guestName}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-auto object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </div>
                <p className="pt-2 px-0.5 text-xs font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                  {photo.guestName}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Event Collections */}
      {recentEntries.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
              Archive Index
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
              Recent Event Collections
            </h2>
          </div>

          <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] divide-y divide-[#E5E5E5] dark:divide-[#2B2B2B]">
            {recentEntries.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => void handleOpenRecentCode(item.id)}
                  className="flex-1 min-w-0 text-left flex items-center justify-between gap-4 hover:opacity-75 transition-opacity cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-serif text-lg font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                      {item.name}
                    </p>
                    <p className="font-mono text-xs text-[#777777] dark:text-[#9E9E9E]">
                      {item.id} · {item.eventDate} · {item.role}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#BFC0C0] shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeRecentEvent(item.id);
                    onRefreshRecent();
                  }}
                  aria-label={`Remove ${item.name} from recent collections`}
                  className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#BFC0C0] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
