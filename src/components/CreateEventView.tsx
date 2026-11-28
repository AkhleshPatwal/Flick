import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Calendar,
  Camera,
  Clock,
  Lock,
  MapPin,
  Plus,
  Shield,
  Upload,
  Users,
} from 'lucide-react';
import { DEFAULT_EVENT_COVER, EDITORIAL_COVER_PRESETS } from '../lib/editorialCovers';
import { createEvent } from '../lib/eventService';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import { VALIDATION_LIMITS, type EventPrivacy, type FlickEvent } from '../types';

interface CreateEventViewProps {
  currentUid: string;
  onBackHome: () => void;
  onEventCreated: (event: FlickEvent) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultRevealLocalString(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(9, 0, 0, 0);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const d = String(tomorrow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}T09:00`;
}

const EXPOSURE_PRESETS = [10, 15, 24, 36] as const;

export function CreateEventView({
  currentUid,
  onBackHome,
  onEventCreated,
}: CreateEventViewProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState(DEFAULT_EVENT_COVER);
  const [eventDate, setEventDate] = useState(getTodayDateString);
  const [maxParticipants, setMaxParticipants] = useState('');
  const [photoLimit, setPhotoLimit] = useState<number>(15);
  const [enableRevealTime, setEnableRevealTime] = useState(true);
  const [revealDateTime, setRevealDateTime] = useState(getDefaultRevealLocalString);
  const [hostPin, setHostPin] = useState('');
  const [privacy, setPrivacy] = useState<EventPrivacy>('open');

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleUploadCover = async (file?: File) => {
    if (!file) return;
    setError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1280, 0.78, 550000);
      setCoverImageUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process selected cover image.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    let revealMs: number | null = null;
    if (enableRevealTime) {
      const parsed = new Date(revealDateTime).getTime();
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setError('Please select a valid Reveal Time or toggle reveal lock off.');
        return;
      }
      revealMs = parsed;
    }

    const parsedMax = maxParticipants.trim() ? parseInt(maxParticipants.trim(), 10) : null;

    setCreating(true);
    try {
      const created = await createEvent({
        name,
        description,
        location,
        coverImageUrl,
        eventDate,
        photoLimit,
        maxParticipants: Number.isFinite(parsedMax) && parsedMax! > 0 ? parsedMax : null,
        privacy,
        revealAt: revealMs,
        pin: enableRevealTime ? hostPin : undefined,
        hostUid: currentUid,
      });
      onEventCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    } finally {
      setCreating(false);
    }
  };

  const previewDate = eventDate
    ? new Date(`${eventDate}T12:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Date TBD';

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      <button
        type="button"
        onClick={onBackHome}
        className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </button>

      <div className="space-y-1.5 pb-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
          New Camera Roll
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
          Set up your shared camera
        </h1>
        <p className="text-sm text-[#777777] dark:text-[#9E9E9E]">
          Configure exposures, cover framing, privacy, and an optional darkroom reveal countdown.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Column */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 sm:p-8 space-y-6"
        >
          {/* Name & Description */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="create-event-name"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                Event Name
              </label>
              <input
                id="create-event-name"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.EVENT_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Amalfi Summer · Nora & Sam"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="create-event-desc"
                className="block text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                Editorial Description
              </label>
              <textarea
                id="create-event-desc"
                rows={2}
                maxLength={VALIDATION_LIMITS.EVENT_DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="A short note for guests joining this roll..."
                className="w-full p-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
              />
            </div>
          </div>

          {/* Date, Location & Participants */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="create-event-date"
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Date</span>
              </label>
              <input
                id="create-event-date"
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] font-mono text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:border-[#171717]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="create-event-location"
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Location</span>
              </label>
              <input
                id="create-event-location"
                type="text"
                maxLength={VALIDATION_LIMITS.EVENT_LOCATION_MAX}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City or venue"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="create-max-guests"
                className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Max Guests</span>
              </label>
              <input
                id="create-max-guests"
                type="number"
                min={1}
                max={500}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(e.target.value)}
                placeholder="Unlimited"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] font-mono text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717]"
              />
            </div>
          </div>

          {/* Cover Photograph Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
                Event Cover Photograph
              </span>
              <label className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer hover:underline">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Custom Cover</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadCover(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {EDITORIAL_COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setCoverImageUrl(preset.url)}
                  className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer ${
                    coverImageUrl === preset.url
                      ? 'border-[#171717] dark:border-[#F5F5F5] ring-1 ring-[#171717] dark:ring-[#F5F5F5]'
                      : 'border-[#E5E5E5] dark:border-[#2B2B2B] opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="aspect-[4/3] bg-[#F5F5F5] overflow-hidden">
                    <img
                      src={preset.url}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover grayscale"
                    />
                  </div>
                  <p className="px-2 py-1.5 text-[11px] font-medium text-[#171717] dark:text-[#F5F5F5] truncate bg-[#FAFAFA] dark:bg-[#1E1E1E]">
                    {preset.label}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Exposures Per Participant */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="create-photo-limit"
                className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]"
              >
                Exposures Per Participant
              </label>
              <span className="font-mono text-xs text-[#171717] dark:text-[#F5F5F5]">
                {photoLimit} frames
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {EXPOSURE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPhotoLimit(preset)}
                  className={`min-h-[44px] px-4 rounded-xl border font-mono text-xs transition-colors cursor-pointer ${
                    photoLimit === preset
                      ? 'bg-[#171717] dark:bg-[#F5F5F5] border-[#171717] dark:border-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] font-semibold'
                      : 'bg-[#FAFAFA] dark:bg-[#1E1E1E] border-[#E5E5E5] dark:border-[#2B2B2B] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717]'
                  }`}
                >
                  {preset}
                </button>
              ))}
              <input
                id="create-photo-limit"
                type="number"
                min={VALIDATION_LIMITS.PHOTO_LIMIT_MIN}
                max={VALIDATION_LIMITS.PHOTO_LIMIT_MAX}
                value={photoLimit}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    setPhotoLimit(Math.max(1, Math.min(100, val)));
                  }
                }}
                aria-label="Custom exposures per guest"
                className="w-24 min-h-[44px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-center font-mono text-xs text-[#171717] dark:text-[#F5F5F5]"
              />
            </div>
          </div>

          {/* Photo Reveal Settings */}
          <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] p-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  Timed Photo Reveal (Optional)
                </p>
                <p className="text-xs text-[#777777] dark:text-[#9E9E9E]">
                  {enableRevealTime
                    ? 'Exposures stay hidden in the darkroom until the reveal timestamp.'
                    : 'Frames appear immediately in the shared gallery as guests shoot.'}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={enableRevealTime}
                aria-label="Toggle timed photo reveal"
                onClick={() => setEnableRevealTime((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  enableRevealTime
                    ? 'bg-[#171717] dark:bg-[#F5F5F5] border-[#171717] dark:border-[#F5F5F5]'
                    : 'bg-[#E5E5E5] dark:bg-[#2B2B2B] border-[#E5E5E5] dark:border-[#2B2B2B]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-[#FFFFFF] dark:bg-[#171717] shadow transition-transform ${
                    enableRevealTime ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {enableRevealTime && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
                <div className="space-y-1.5">
                  <label
                    htmlFor="create-reveal-time"
                    className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#777777]"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Reveal Date &amp; Time</span>
                  </label>
                  <input
                    id="create-reveal-time"
                    type="datetime-local"
                    required={enableRevealTime}
                    value={revealDateTime}
                    onChange={(e) => setRevealDateTime(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] font-mono text-xs text-[#171717] dark:text-[#F5F5F5]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="create-host-pin"
                    className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#777777]"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>4-Digit Host PIN</span>
                  </label>
                  <input
                    id="create-host-pin"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    maxLength={4}
                    required={enableRevealTime}
                    value={hostPin}
                    onChange={(e) => setHostPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 2468"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] font-mono text-sm tracking-[0.25em] text-[#171717] dark:text-[#F5F5F5] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#BFC0C0]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Privacy Settings */}
          <div className="space-y-2">
            <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
              <Shield className="w-3.5 h-3.5" />
              <span>Privacy Settings</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    value: 'open',
                    title: 'Code & Link Access',
                    desc: 'Anyone with your 6-character code or QR link can join.',
                  },
                  {
                    value: 'invite_only',
                    title: 'Invite Link / QR Only',
                    desc: 'Guests join directly through your shared invitation link or poster.',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPrivacy(opt.value)}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    privacy === opt.value
                      ? 'bg-[#171717] dark:bg-[#F5F5F5] border-[#171717] dark:border-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717]'
                      : 'bg-[#FAFAFA] dark:bg-[#1E1E1E] border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5]'
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.title}</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      privacy === opt.value
                        ? 'text-[#BFC0C0] dark:text-[#555555]'
                        : 'text-[#777777] dark:text-[#9E9E9E]'
                    }`}
                  >
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? 'Creating Camera Roll...' : 'Create Event & Generate QR'}</span>
          </button>
        </form>

        {/* Live Preview Column */}
        <aside className="lg:col-span-5 lg:sticky lg:top-8 space-y-3">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
            Live Scrapbook Card Preview
          </p>

          <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 pb-5 shadow-[0_14px_38px_-18px_rgba(0,0,0,0.14)] space-y-4">
            <div className="relative aspect-[4/3] w-full rounded-md overflow-hidden bg-[#F5F5F5] dark:bg-[#1E1E1E]">
              <img
                src={coverImageUrl || DEFAULT_EVENT_COVER}
                alt="Event cover preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover grayscale"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#171717]/75 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-[#FFFFFF] text-[11px] font-mono">
                <span>{enableRevealTime ? 'DARKROOM LOCKED' : 'LIVE GALLERY'}</span>
                <span>{photoLimit} EXP</span>
              </div>
            </div>

            <div className="px-1.5 space-y-2">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]">
                <span>{previewDate}</span>
                {location.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{location.trim()}</span>
                  </>
                )}
              </div>

              <h3 className="font-serif text-2xl font-semibold text-[#171717] dark:text-[#F5F5F5] text-balance">
                {name.trim() || 'Untitled Camera Roll'}
              </h3>

              <p className="font-serif italic text-sm text-[#777777] dark:text-[#9E9E9E] line-clamp-2">
                {description.trim()
                  ? `“${description.trim()}”`
                  : '“Unfiltered frames collected together in monochrome.”'}
              </p>

              <div className="pt-2 border-t border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-between text-xs text-[#777777] dark:text-[#9E9E9E]">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#BFC0C0]" />
                  <span>{photoLimit} shots / guest</span>
                </span>
                <span>
                  {maxParticipants.trim() ? `Up to ${maxParticipants.trim()} guests` : 'Open guest list'}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
