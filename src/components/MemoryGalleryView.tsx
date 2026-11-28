import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  FolderArchive,
  Image as ImageIcon,
  QrCode,
  Share2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import JSZip from 'jszip';
import { deletePhoto } from '../lib/eventService';
import type { FlickEvent, FlickGuest, FlickPhoto } from '../types';
import { MemoryDetailModal } from './MemoryDetailModal';

interface MemoryGalleryViewProps {
  mode: 'event' | 'global';
  event?: FlickEvent;
  eventsById?: Record<string, FlickEvent>;
  guest?: FlickGuest;
  currentUid: string;
  currentUserName: string;
  isHost?: boolean;
  photos: FlickPhoto[];
  loading: boolean;
  onOpenCamera?: () => void;
  onBackToEvent?: () => void;
  onOpenQr?: () => void;
  onOpenEvent?: (ev: FlickEvent) => void;
  onDeleteEvent?: () => void;
}

type SortOption = 'newest' | 'oldest' | 'photographer';

function formatPhotoTime(takenAt: number): string {
  return new Date(takenAt).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatPhotoDate(takenAt: number): string {
  return new Date(takenAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function fetchImageBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Failed to fetch photo for download.');
  }
  return response.blob();
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export function MemoryGalleryView({
  mode,
  event,
  eventsById = {},
  guest,
  currentUid,
  currentUserName,
  isHost = false,
  photos,
  loading,
  onOpenCamera,
  onBackToEvent,
  onOpenQr,
  onOpenEvent,
  onDeleteEvent,
}: MemoryGalleryViewProps) {
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [photographerFilter, setPhotographerFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const uniqueEventOptions = useMemo(() => {
    const map = new Map<string, string>();
    photos.forEach((p) => {
      const ev = eventsById[p.eventId];
      map.set(p.eventId, ev ? ev.name : p.eventId);
    });
    return Array.from(map.entries());
  }, [photos, eventsById]);

  const uniquePhotographers = useMemo(() => {
    const set = new Set<string>();
    photos.forEach((p) => {
      if (eventFilter === 'all' || p.eventId === eventFilter) {
        set.add(p.guestName);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [photos, eventFilter]);

  const filteredPhotos = useMemo(() => {
    const list = photos.filter((p) => {
      if (mode === 'global' && eventFilter !== 'all' && p.eventId !== eventFilter) return false;
      if (photographerFilter !== 'all' && p.guestName !== photographerFilter) return false;
      return true;
    });

    if (sortBy === 'oldest') {
      return [...list].sort((a, b) => a.takenAt - b.takenAt);
    }
    if (sortBy === 'photographer') {
      return [...list].sort(
        (a, b) => a.guestName.localeCompare(b.guestName) || b.takenAt - a.takenAt,
      );
    }
    return [...list].sort((a, b) => b.takenAt - a.takenAt);
  }, [photos, mode, eventFilter, photographerFilter, sortBy]);

  const selectedIndex = useMemo(() => {
    if (!selectedPhotoId) return null;
    const idx = filteredPhotos.findIndex((p) => `${p.eventId}:${p.id}` === selectedPhotoId);
    return idx >= 0 ? idx : null;
  }, [filteredPhotos, selectedPhotoId]);

  const activePhoto = selectedIndex !== null ? filteredPhotos[selectedIndex] || null : null;

  const canDeletePhoto = (photo: FlickPhoto) => {
    const parent = event || eventsById[photo.eventId];
    const hostCheck = isHost || (parent ? parent.hostUid === currentUid : false);
    return hostCheck || photo.guestUid === currentUid;
  };

  const handleDownloadSingle = async (photo: FlickPhoto) => {
    setActionError('');
    setDownloadingId(photo.id);
    try {
      const blob = await fetchImageBlob(photo.imageUrl);
      const safeGuest = photo.guestName.replace(/[^a-zA-Z0-9_-]/g, '_');
      triggerBlobDownload(blob, `${photo.eventId}-${safeGuest}-${photo.id}.jpg`);
    } catch {
      setActionError('Could not download this photograph.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSharePhoto = async (photo: FlickPhoto) => {
    const ev = event || eventsById[photo.eventId];
    const shareUrl = `${window.location.origin}${window.location.pathname}?event=${photo.eventId}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${ev?.name || 'Flick'} — Frame by ${photo.guestName}`,
          text: photo.caption || `Captured by ${photo.guestName}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedId(`${photo.eventId}:${photo.id}`);
      window.setTimeout(() => setSharedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownloadAll = async () => {
    if (filteredPhotos.length === 0 || downloadingAll) return;
    setActionError('');
    setDownloadingAll(true);
    try {
      const zip = new JSZip();
      const folderName = event
        ? event.name.replace(/[^a-zA-Z0-9_-]/g, '_') || event.id
        : 'flick-memories';
      const folder = zip.folder(folderName) || zip;

      await Promise.all(
        filteredPhotos.map(async (photo, idx) => {
          const blob = await fetchImageBlob(photo.imageUrl);
          const safeGuest = photo.guestName.replace(/[^a-zA-Z0-9_-]/g, '_');
          const num = String(idx + 1).padStart(3, '0');
          folder.file(`${num}-${safeGuest}-${photo.id}.jpg`, blob);
        }),
      );

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(zipBlob, `${event ? event.id : 'flick'}-scrapbook.zip`);
    } catch {
      setActionError('Could not package photos into a ZIP archive.');
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDelete = async (photo: FlickPhoto) => {
    if (deletingId) return;
    setActionError('');
    setDeletingId(photo.id);
    try {
      await deletePhoto(photo.eventId, photo);
      setSelectedPhotoId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete photograph.');
    } finally {
      setDeletingId(null);
    }
  };

  const shotsLeft = event && guest ? Math.max(0, event.photoLimit - guest.shotsTaken) : 0;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      {mode === 'event' && onBackToEvent && (
        <button
          type="button"
          onClick={onBackToEvent}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Event Scrapbook</span>
        </button>
      )}

      {/* Editorial Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-5 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
            {mode === 'event'
              ? `${event?.revealAt ? 'Unlocked Roll' : 'Live Scrapbook'} · ${filteredPhotos.length} Frames`
              : `Personal & Shared Collections · ${filteredPhotos.length} Frames`}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#171717] dark:text-[#F5F5F5] text-balance">
            {mode === 'event' && event ? event.name : 'Memory Gallery'}
          </h1>
          {mode === 'event' && event?.description && (
            <p className="font-serif italic text-sm text-[#777777] dark:text-[#9E9E9E]">
              “{event.description}”
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mode === 'event' && onOpenQr && (
            <button
              type="button"
              onClick={onOpenQr}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#777777]" />
              <span>Invite</span>
            </button>
          )}

          {mode === 'event' && onOpenCamera && shotsLeft > 0 && (
            <button
              type="button"
              onClick={onOpenCamera}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4 text-[#777777]" />
              <span>Capture ({shotsLeft} left)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleDownloadAll()}
            disabled={filteredPhotos.length === 0 || downloadingAll}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderArchive className="w-4 h-4" />
            <span>{downloadingAll ? 'Preparing ZIP...' : 'Download All'}</span>
          </button>

          {mode === 'event' && isHost && onDeleteEvent && (
            <button
              type="button"
              onClick={onDeleteEvent}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#B91C1C] dark:text-red-400 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#F5F5F5] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Roll</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      {photos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filter</span>
            </span>

            {mode === 'global' && uniqueEventOptions.length > 1 && (
              <select
                aria-label="Filter by event collection"
                value={eventFilter}
                onChange={(e) => {
                  setEventFilter(e.target.value);
                  setPhotographerFilter('all');
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none cursor-pointer"
              >
                <option value="all">All Event Rolls</option>
                {uniqueEventOptions.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by photographer"
              value={photographerFilter}
              onChange={(e) => setPhotographerFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none cursor-pointer"
            >
              <option value="all">All Photographers</option>
              {uniquePhotographers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5F5F5] dark:bg-[#1A1A1A] border border-[#E5E5E5] dark:border-[#2B2B2B]">
            {(
              [
                { key: 'newest', label: 'Newest' },
                { key: 'oldest', label: 'Oldest' },
                { key: 'photographer', label: 'By Guest' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortBy(opt.key)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  sortBy === opt.key
                    ? 'bg-[#FFFFFF] dark:bg-[#171717] text-[#171717] dark:text-[#F5F5F5] shadow-xs'
                    : 'text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {actionError && (
        <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
          {actionError}
        </p>
      )}

      {/* Loading Skeletons / Empty State / Pinterest Masonry Polaroid Grid */}
      {loading ? (
        <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-5 space-y-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="break-inside-avoid rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 space-y-3 animate-pulse"
            >
              <div
                className={`w-full rounded bg-[#EFEFEF] dark:bg-[#222222] ${
                  n % 2 === 0 ? 'aspect-[3/4]' : 'aspect-[4/3]'
                }`}
              />
              <div className="h-3.5 w-2/3 bg-[#EFEFEF] dark:bg-[#222222] rounded" />
              <div className="h-3 w-1/2 bg-[#EFEFEF] dark:bg-[#222222] rounded" />
            </div>
          ))}
        </div>
      ) : filteredPhotos.length === 0 ? (
        <div className="rounded-2xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-center text-[#777777] mx-auto">
            <ImageIcon className="w-5 h-5" />
          </div>
          <h3 className="font-serif text-2xl font-semibold text-[#171717] dark:text-[#F5F5F5]">
            No developed frames yet
          </h3>
          <p className="text-sm text-[#777777] dark:text-[#9E9E9E] max-w-md mx-auto">
            {mode === 'event'
              ? 'This shared gallery is open—capture the first exposure or invite guests with your QR sign.'
              : 'Revealed photographs from your created and joined events will appear here in a masonry archive.'}
          </p>
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-5 space-y-5">
          {filteredPhotos.map((photo) => {
            const parentEv = event || eventsById[photo.eventId];
            const dateText = formatPhotoDate(photo.takenAt);
            const timeText = formatPhotoTime(photo.takenAt);
            const isDownloading = downloadingId === photo.id;
            const isShared = sharedId === `${photo.eventId}:${photo.id}`;
            const allowDelete = canDeletePhoto(photo);

            return (
              <article
                key={`${photo.eventId}:${photo.id}`}
                className="break-inside-avoid rounded-xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-2.5 pb-3.5 shadow-[0_10px_28px_-14px_rgba(0,0,0,0.1)] hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.16)] transition-all duration-200 group"
              >
                <button
                  type="button"
                  onClick={() => setSelectedPhotoId(`${photo.eventId}:${photo.id}`)}
                  className="relative w-full overflow-hidden rounded-md bg-[#F5F5F5] dark:bg-[#1E1E1E] block cursor-zoom-in focus-visible:outline-2 focus-visible:outline-[#171717]"
                >
                  <img
                    src={photo.imageUrl}
                    alt={photo.caption || `Frame by ${photo.guestName}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    style={
                      photo.aspectRatio
                        ? { aspectRatio: String(photo.aspectRatio) }
                        : undefined
                    }
                    className="w-full h-auto object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                </button>

                {/* Polaroid Chin Metadata */}
                <div className="pt-3 px-1 space-y-2">
                  {photo.caption ? (
                    <p className="font-serif italic text-sm text-[#171717] dark:text-[#F5F5F5] leading-snug line-clamp-2">
                      “{photo.caption}”
                    </p>
                  ) : (
                    mode === 'global' &&
                    parentEv && (
                      <button
                        type="button"
                        onClick={() => onOpenEvent && onOpenEvent(parentEv)}
                        className="font-serif italic text-xs text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer block truncate"
                      >
                        {parentEv.name}
                      </button>
                    )
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
                        {photo.guestName}
                      </p>
                      <p className="font-mono text-[11px] text-[#777777] dark:text-[#9E9E9E] truncate">
                        {dateText} · {timeText}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleSharePhoto(photo)}
                        aria-label="Share photograph"
                        className="min-h-[36px] min-w-[36px] rounded-lg text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#222222] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        {isShared ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownloadSingle(photo)}
                        disabled={isDownloading}
                        aria-label={`Download photo by ${photo.guestName}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#222222] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>

                      {allowDelete && (
                        <button
                          type="button"
                          onClick={() => setSelectedPhotoId(`${photo.eventId}:${photo.id}`)}
                          aria-label={`Manage or delete photo by ${photo.guestName}`}
                          className="min-h-[36px] min-w-[36px] rounded-lg text-[#BFC0C0] hover:text-[#B91C1C] hover:bg-[#F5F5F5] dark:hover:bg-[#222222] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activePhoto && selectedIndex !== null && (
        <MemoryDetailModal
          photo={activePhoto}
          eventName={event?.name || eventsById[activePhoto.eventId]?.name || activePhoto.eventId}
          currentIndex={selectedIndex}
          totalCount={filteredPhotos.length}
          currentUid={currentUid}
          currentUserName={currentUserName}
          isHost={isHost || eventsById[activePhoto.eventId]?.hostUid === currentUid}
          onClose={() => setSelectedPhotoId(null)}
          onPrev={() => {
            const prevIdx = (selectedIndex - 1 + filteredPhotos.length) % filteredPhotos.length;
            const target = filteredPhotos[prevIdx];
            if (target) setSelectedPhotoId(`${target.eventId}:${target.id}`);
          }}
          onNext={() => {
            const nextIdx = (selectedIndex + 1) % filteredPhotos.length;
            const target = filteredPhotos[nextIdx];
            if (target) setSelectedPhotoId(`${target.eventId}:${target.id}`);
          }}
          onDownload={handleDownloadSingle}
          onDelete={handleDelete}
          downloading={downloadingId === activePhoto.id}
          deleting={deletingId === activePhoto.id}
        />
      )}
    </div>
  );
}
