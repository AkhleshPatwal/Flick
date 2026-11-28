import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Film,
  Images,
  Lock,
  LockOpen,
  MapPin,
  QrCode,
  Settings,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_EVENT_COVER, EDITORIAL_COVER_PRESETS } from '../lib/editorialCovers';
import { subscribeEventGuests, updateEventSettings } from '../lib/eventService';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import {
  VALIDATION_LIMITS,
  type EventPrivacy,
  type FlickEvent,
  type FlickGuest,
} from '../types';

interface EventDetailViewProps {
  event: FlickEvent;
  guest: FlickGuest | null;
  isHost: boolean;
  isRevealed: boolean;
  onBackHome: () => void;
  onOpenCamera: () => void;
  onOpenRollOrGallery: () => void;
  onOpenQr: () => void;
  onOpenHostOverride: () => void;
  onDeleteEvent: () => void;
}

function formatMiniCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (days > 0) return `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function EventDetailView({
  event,
  guest,
  isHost,
  isRevealed,
  onBackHome,
  onOpenCamera,
  onOpenRollOrGallery,
  onOpenQr,
  onOpenHostOverride,
  onDeleteEvent,
}: EventDetailViewProps) {
  const [guests, setGuests] = useState<FlickGuest[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [showSettings, setShowSettings] = useState(false);

  // Settings form state
  const [editName, setEditName] = useState(event.name);
  const [editDescription, setEditDescription] = useState(event.description || '');
  const [editLocation, setEditLocation] = useState(event.location || '');
  const [editCoverUrl, setEditCoverUrl] = useState(event.coverImageUrl || DEFAULT_EVENT_COVER);
  const [editPhotoLimit, setEditPhotoLimit] = useState(event.photoLimit);
  const [editMaxParticipants, setEditMaxParticipants] = useState(
    event.maxParticipants ? String(event.maxParticipants) : '',
  );
  const [editPrivacy, setEditPrivacy] = useState<EventPrivacy>(event.privacy || 'open');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    const unsub = subscribeEventGuests(event.id, (list) => {
      setGuests(list);
    });
    return () => unsub();
  }, [event.id]);

  useEffect(() => {
    if (isRevealed || !event.revealAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isRevealed, event.revealAt]);

  useEffect(() => {
    setEditName(event.name);
    setEditDescription(event.description || '');
    setEditLocation(event.location || '');
    setEditCoverUrl(event.coverImageUrl || DEFAULT_EVENT_COVER);
    setEditPhotoLimit(event.photoLimit);
    setEditMaxParticipants(event.maxParticipants ? String(event.maxParticipants) : '');
    setEditPrivacy(event.privacy || 'open');
  }, [event]);

  const coverSrc = event.coverImageUrl || DEFAULT_EVENT_COVER;
  const shotsTaken = guest?.shotsTaken ?? 0;
  const shotsLeft = Math.max(0, event.photoLimit - shotsTaken);
  const formattedDate = new Date(`${event.eventDate}T12:00:00`).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const stripTotal = Math.max(8, Math.min(16, event.totalPhotos || 8));
  const totalEstimatedCapacity =
    Math.max(1, guests.length) * event.photoLimit;
  const progressPct = Math.min(
    100,
    Math.round((event.totalPhotos / Math.max(1, totalEstimatedCapacity)) * 100),
  );

  const handleUploadCover = async (file?: File) => {
    if (!file) return;
    setSettingsError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1280, 0.78, 550000);
      setEditCoverUrl(dataUrl);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    setSavingSettings(true);
    try {
      const parsedMax = editMaxParticipants.trim()
        ? parseInt(editMaxParticipants.trim(), 10)
        : null;
      await updateEventSettings(event.id, {
        name: editName,
        description: editDescription,
        location: editLocation,
        coverImageUrl: editCoverUrl,
        photoLimit: editPhotoLimit,
        maxParticipants: Number.isFinite(parsedMax) ? parsedMax : null,
        privacy: editPrivacy,
      });
      setShowSettings(false);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQr}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-4 h-4 text-[#777777]" />
            <span>Invite Participants</span>
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-[#777777]" />
              <span>Event Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* Editorial Cover Hero */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] overflow-hidden shadow-[0_12px_36px_-20px_rgba(0,0,0,0.12)]">
        <div className="relative h-56 sm:h-72 w-full bg-[#F5F5F5] dark:bg-[#1E1E1E] overflow-hidden">
          <img
            src={coverSrc}
            alt={event.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover grayscale"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#171717]/85 via-[#171717]/30 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 text-[#FFFFFF] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#BFC0C0]">
                {formattedDate}
                {event.location ? ` · ${event.location}` : ''} · Roll {event.id}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-balance">
                {event.name}
              </h1>
              {event.description && (
                <p className="font-serif italic text-sm sm:text-base text-[#E5E5E5]">
                  “{event.description}”
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenCamera}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#171717] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#F5F5F5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>{guest ? `Take Photo (${shotsLeft} left)` : 'Open Camera'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenRollOrGallery}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171717]/85 backdrop-blur-md border border-white/25 text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#171717] transition-colors cursor-pointer whitespace-nowrap"
              >
                {isRevealed ? <Images className="w-4 h-4" /> : <Film className="w-4 h-4" />}
                <span>{isRevealed ? 'Open Gallery' : 'Developing Room'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Telemetry Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5E5] dark:divide-[#2B2B2B]">
          <div className="p-5 space-y-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
              Photographs Captured
            </p>
            <p className="font-mono text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {event.totalPhotos}
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
              Your Remaining Frames
            </p>
            <p className="font-mono text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {shotsLeft} / {event.photoLimit}
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
              Participants
            </p>
            <p className="font-mono text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {guests.length}
              {event.maxParticipants ? ` / ${event.maxParticipants}` : ''}
            </p>
          </div>

          <div className="p-5 space-y-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
              Reveal Status
            </p>
            <p className="font-mono text-xl sm:text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {isRevealed
                ? event.revealAt
                  ? 'Revealed'
                  : 'Live Roll'
                : formatMiniCountdown((event.revealAt ?? now) - now)}
            </p>
          </div>
        </div>
      </section>

      {/* Shared Film Strip Progress + Participants Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Shared Visual Film Strip */}
        <section className="lg:col-span-7 rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
                Shared Film Progress
              </p>
              <h2 className="font-serif text-2xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Collective 35mm Roll
              </h2>
            </div>
            <span className="font-mono text-xs text-[#777777] dark:text-[#9E9E9E]">
              {progressPct}% exposed
            </span>
          </div>

          {/* 35mm Monochrome Sprocket Strip */}
          <div className="rounded-xl bg-[#171717] p-4 space-y-3 overflow-hidden">
            <div className="flex justify-between gap-1.5">
              {Array.from({ length: 18 }).map((_, i) => (
                <span key={`t-${i}`} className="w-3 h-2 rounded-[1px] bg-[#0D0D0D] border border-white/10" />
              ))}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {Array.from({ length: Math.min(8, stripTotal) }).map((_, idx) => {
                const captured = idx < event.totalPhotos;
                return (
                  <div
                    key={idx}
                    className={`aspect-[3/4] rounded border flex flex-col items-center justify-center ${
                      captured
                        ? 'bg-[#2A2A2A] border-[#BFC0C0]/45 text-[#FFFFFF]'
                        : 'bg-[#121212] border-white/10 text-[#777777]'
                    }`}
                  >
                    {captured ? (
                      isRevealed ? (
                        <Images className="w-3.5 h-3.5 text-[#F5F5F5]" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#BFC0C0]" />
                      )
                    ) : null}
                    <span className="font-mono text-[10px] mt-1">{idx + 1}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-between gap-1.5">
              {Array.from({ length: 18 }).map((_, i) => (
                <span key={`b-${i}`} className="w-3 h-2 rounded-[1px] bg-[#0D0D0D] border border-white/10" />
              ))}
            </div>
          </div>

          {!isRevealed && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[#777777] dark:text-[#9E9E9E]">
                Frames stay sealed until the reveal countdown completes.
              </p>
              <button
                type="button"
                onClick={onOpenHostOverride}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] inline-flex items-center gap-1.5 hover:bg-[#171717] hover:text-[#FFFFFF] dark:hover:bg-[#F5F5F5] dark:hover:text-[#171717] transition-colors cursor-pointer whitespace-nowrap"
              >
                <LockOpen className="w-3.5 h-3.5" />
                <span>Host Override: Unlock Now</span>
              </button>
            </div>
          )}
        </section>

        {/* Participants Roster */}
        <section className="lg:col-span-5 rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
                Contributors
              </p>
              <h2 className="font-serif text-2xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
                Participants
              </h2>
            </div>
            <Users className="w-4 h-4 text-[#BFC0C0]" />
          </div>

          {guests.length === 0 ? (
            <p className="text-xs text-[#777777] dark:text-[#9E9E9E] italic py-4">
              Share the QR code or invite link so guests appear here as they join.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E5E5] dark:divide-[#2B2B2B]">
              {guests.map((g) => (
                <li key={g.guestUid} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {g.avatarUrl ? (
                      <img
                        src={g.avatarUrl}
                        alt={g.displayName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover grayscale border border-[#E5E5E5] dark:border-[#2B2B2B] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#F5F5F5] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center font-serif text-sm font-semibold text-[#171717] dark:text-[#F5F5F5] shrink-0">
                        {g.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#171717] dark:text-[#F5F5F5] truncate">
                        {g.displayName}
                        {g.guestUid === event.hostUid ? ' · Host' : ''}
                      </p>
                      <p className="font-mono text-[11px] text-[#777777] dark:text-[#9E9E9E]">
                        {g.shotsTaken} / {event.photoLimit} exposures
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Host Event Settings Modal */}
      {showSettings && isHost && (
        <div
          className="fixed inset-0 z-50 bg-[#171717]/65 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-settings-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-between">
              <h2
                id="event-settings-title"
                className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5]"
              >
                Event Settings
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="p-6 space-y-4 overflow-y-auto">
              <div className="space-y-1">
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                  Event Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.EVENT_NAME_MAX}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                  Editorial Description
                </label>
                <textarea
                  rows={2}
                  maxLength={VALIDATION_LIMITS.EVENT_DESCRIPTION_MAX}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                    <MapPin className="w-3 h-3" />
                    <span>Location</span>
                  </label>
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.EVENT_LOCATION_MAX}
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                    Exposures / Guest
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editPhotoLimit}
                    onChange={(e) => setEditPhotoLimit(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm font-mono text-[#171717] dark:text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                    Max Participants
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    placeholder="Unlimited"
                    value={editMaxParticipants}
                    onChange={(e) => setEditMaxParticipants(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm font-mono text-[#171717] dark:text-[#F5F5F5]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                    Privacy
                  </label>
                  <select
                    value={editPrivacy}
                    onChange={(e) => setEditPrivacy(e.target.value as EventPrivacy)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5]"
                  >
                    <option value="open">Code &amp; Link Access</option>
                    <option value="invite_only">Invite Link / QR Only</option>
                  </select>
                </div>
              </div>

              {/* Cover Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-[0.14em] text-[#777777]">
                    Cover Photograph
                  </span>
                  <label className="text-xs font-medium text-[#171717] dark:text-[#F5F5F5] inline-flex items-center gap-1.5 cursor-pointer hover:underline">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadCover(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {EDITORIAL_COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEditCoverUrl(preset.url)}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer ${
                        editCoverUrl === preset.url
                          ? 'border-[#171717] dark:border-[#F5F5F5]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover grayscale"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {settingsError && (
                <p role="alert" className="text-xs text-[#B91C1C] font-medium">
                  {settingsError}
                </p>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    onDeleteEvent();
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-[#B91C1C] hover:bg-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Event</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#F5F5F5] dark:bg-[#222222] text-xs font-medium text-[#171717] dark:text-[#F5F5F5] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="min-h-[42px] px-5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold cursor-pointer"
                  >
                    {savingSettings ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
