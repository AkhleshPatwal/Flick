import { useEffect, useState, type FormEvent } from 'react';
import { Check, Moon, Sun, Upload } from 'lucide-react';
import { DEFAULT_EVENT_COVER } from '../lib/editorialCovers';
import { saveUserProfile } from '../lib/eventService';
import { compressImageFileToDataUrl } from '../lib/imageUtils';
import { setStoredGuestName, type ThemeMode } from '../lib/storageLocal';
import {
  VALIDATION_LIMITS,
  type FlickEvent,
  type FlickPhoto,
  type UserProfile,
} from '../types';

interface ProfileViewProps {
  currentUid: string;
  profile: UserProfile | null;
  fallbackName: string;
  events: FlickEvent[];
  photos: FlickPhoto[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenEvent: (ev: FlickEvent) => void;
  onOpenGallery: () => void;
}

type ProfileTab = 'collections' | 'created' | 'joined';

export function ProfileView({
  currentUid,
  profile,
  fallbackName,
  events,
  photos,
  theme,
  onToggleTheme,
  onOpenEvent,
  onOpenGallery,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(
    () => profile?.displayName || fallbackName || 'Guest Photographer',
  );
  const [bio, setBio] = useState(() => profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(() => profile?.avatarUrl || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ProfileTab>('collections');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setBio(profile.bio);
      setAvatarUrl(profile.avatarUrl || '');
    }
  }, [profile]);

  const createdEvents = events.filter((ev) => ev.hostUid === currentUid);
  const joinedEvents = events.filter((ev) => ev.hostUid !== currentUid);
  const myPhotos = photos.filter((p) => p.guestUid === currentUid);

  const handleUploadAvatar = async (file?: File) => {
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFileToDataUrl(file, 480, 0.8, 220000);
      setAvatarUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process avatar image.');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const saved = await saveUserProfile(currentUid, {
        displayName,
        bio,
        avatarUrl,
      });
      setStoredGuestName(saved.displayName);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-10">
      {/* Editorial Profile Header Card */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-6 sm:p-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="flex items-start gap-5">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover grayscale border border-[#E5E5E5] dark:border-[#2B2B2B]"
                />
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#F5F5F5] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center font-serif text-3xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
                  {(displayName || 'F').charAt(0).toUpperCase()}
                </div>
              )}

              <label
                aria-label="Upload profile picture"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] flex items-center justify-center shadow cursor-pointer hover:scale-105 transition-transform"
              >
                <Upload className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadAvatar(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="space-y-1.5 min-w-0">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
                Photographer Profile
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                {displayName || 'Guest Photographer'}
              </h1>
              <p className="font-serif italic text-sm text-[#777777] dark:text-[#9E9E9E] max-w-lg">
                {bio || 'Collecting candid 35mm frames from shared gatherings.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[42px] px-4 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs font-medium text-[#171717] dark:text-[#F5F5F5] inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer self-start whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-[#BFC0C0]" />
                <span>Editorial Paper (Light)</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[#777777]" />
                <span>Darkroom Mode</span>
              </>
            )}
          </button>
        </div>

        {/* Real Tabular Metrics */}
        <div className="grid grid-cols-3 divide-x divide-[#E5E5E5] dark:divide-[#2B2B2B] border-y border-[#E5E5E5] dark:border-[#2B2B2B]">
          <div className="py-4 pr-4 space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]">
              Created Events
            </p>
            <p className="font-mono text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {createdEvents.length}
            </p>
          </div>
          <div className="py-4 px-4 space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]">
              Joined Events
            </p>
            <p className="font-mono text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {joinedEvents.length}
            </p>
          </div>
          <div className="py-4 pl-4 space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]">
              Frames Captured
            </p>
            <p className="font-mono text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
              {myPhotos.length}
            </p>
          </div>
        </div>

        {/* Edit Profile Form */}
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor="profile-username"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]"
            >
              Username
            </label>
            <input
              id="profile-username"
              type="text"
              required
              maxLength={VALIDATION_LIMITS.GUEST_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5]"
            />
          </div>

          <div className="md:col-span-6 space-y-1.5">
            <label
              htmlFor="profile-bio"
              className="block text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E]"
            >
              Short Biography
            </label>
            <input
              id="profile-bio"
              type="text"
              maxLength={VALIDATION_LIMITS.BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Film enthusiast, weddings & coastal roadtrips..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0]"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#2E2E2E] transition-colors cursor-pointer whitespace-nowrap"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved</span>
                </>
              ) : (
                <span>{saving ? 'Saving...' : 'Save Profile'}</span>
              )}
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
            {error}
          </p>
        )}
      </section>

      {/* Personal Collections & Events Grid */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] dark:border-[#2B2B2B] pb-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5F5F5] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B]">
            {(
              [
                { id: 'collections', label: `Personal Memories (${myPhotos.length})` },
                { id: 'created', label: `Created Events (${createdEvents.length})` },
                { id: 'joined', label: `Joined Events (${joinedEvents.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[#FFFFFF] dark:bg-[#242424] text-[#171717] dark:text-[#F5F5F5] shadow-xs'
                    : 'text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'collections' &&
          (myPhotos.length === 0 ? (
            <p className="text-sm text-[#777777] dark:text-[#9E9E9E] italic py-8 text-center">
              Your revealed photographs from created or joined events will collect here.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {myPhotos.map((photo) => (
                <button
                  key={`${photo.eventId}:${photo.id}`}
                  type="button"
                  onClick={onOpenGallery}
                  className="rounded-xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-2 pb-3 text-left shadow-xs hover:-translate-y-0.5 transition-transform cursor-pointer group"
                >
                  <div className="aspect-[3/4] rounded overflow-hidden bg-[#F5F5F5]">
                    <img
                      src={photo.imageUrl}
                      alt={photo.caption || `Frame #${photo.shotNumber}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <p className="pt-2 px-0.5 font-mono text-[11px] text-[#777777] dark:text-[#9E9E9E] truncate">
                    Roll {photo.eventId} · #{photo.shotNumber}
                  </p>
                </button>
              ))}
            </div>
          ))}

        {(activeTab === 'created' || activeTab === 'joined') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(activeTab === 'created' ? createdEvents : joinedEvents).length === 0 ? (
              <p className="col-span-full text-sm text-[#777777] dark:text-[#9E9E9E] italic py-8 text-center">
                {activeTab === 'created'
                  ? 'You have not created any event rolls yet.'
                  : 'You have not joined any shared event rolls yet.'}
              </p>
            ) : (
              (activeTab === 'created' ? createdEvents : joinedEvents).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onOpenEvent(ev)}
                  className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 pb-4 text-left space-y-3 hover:-translate-y-0.5 transition-transform cursor-pointer group"
                >
                  <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F5F5F5]">
                    <img
                      src={ev.coverImageUrl || DEFAULT_EVENT_COVER}
                      alt={ev.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover grayscale group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="px-1 space-y-1">
                    <h3 className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                      {ev.name}
                    </h3>
                    <p className="font-mono text-xs text-[#777777] dark:text-[#9E9E9E]">
                      {ev.eventDate} · {ev.totalPhotos} frames · {ev.id}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}
