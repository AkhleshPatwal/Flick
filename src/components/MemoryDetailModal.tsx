import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  MessageSquare,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  addPhotoNote,
  deletePhotoNote,
  subscribePhotoNotes,
  updatePhotoCaption,
} from '../lib/eventService';
import { VALIDATION_LIMITS, type FlickPhoto, type FlickPhotoNote } from '../types';

interface MemoryDetailModalProps {
  photo: FlickPhoto;
  eventName: string;
  currentIndex: number;
  totalCount: number;
  currentUid: string;
  currentUserName: string;
  isHost: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDownload: (photo: FlickPhoto) => Promise<void>;
  onDelete: (photo: FlickPhoto) => Promise<void>;
  downloading: boolean;
  deleting: boolean;
}

function formatPhotoTime(takenAt: number): string {
  return new Date(takenAt).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatPhotoDate(takenAt: number): string {
  return new Date(takenAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function MemoryDetailModal({
  photo,
  eventName,
  currentIndex,
  totalCount,
  currentUid,
  currentUserName,
  isHost,
  onClose,
  onPrev,
  onNext,
  onDownload,
  onDelete,
  downloading,
  deleting,
}: MemoryDetailModalProps) {
  const [notes, setNotes] = useState<FlickPhotoNote[]>([]);
  const [commentText, setCommentText] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);

  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(photo.caption || '');
  const [savingCaption, setSavingCaption] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);

  const canEdit = isHost || photo.guestUid === currentUid;

  useEffect(() => {
    setCaptionDraft(photo.caption || '');
    setEditingCaption(false);
    setConfirmDelete(false);
  }, [photo.id, photo.caption]);

  useEffect(() => {
    const unsub = subscribePhotoNotes(photo.eventId, photo, (items) => {
      setNotes(items);
    });
    return () => unsub();
  }, [photo]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === 'Escape') onClose();
        return;
      }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') onPrev();
      else if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onPrev, onNext]);

  const reactions = notes.filter((n) => n.kind === 'reaction');
  const comments = notes.filter((n) => n.kind === 'comment');
  const userReaction = reactions.find((r) => r.authorUid === currentUid);

  const handleToggleHeart = async () => {
    if (submittingNote) return;
    setSubmittingNote(true);
    try {
      if (userReaction) {
        await deletePhotoNote(photo.eventId, photo.id, userReaction.id);
      } else {
        await addPhotoNote({
          eventId: photo.eventId,
          photo,
          authorUid: currentUid,
          authorName: currentUserName || 'Guest',
          kind: 'reaction',
          text: 'heart',
        });
      }
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submittingNote) return;
    setSubmittingNote(true);
    try {
      await addPhotoNote({
        eventId: photo.eventId,
        photo,
        authorUid: currentUid,
        authorName: currentUserName || 'Guest',
        kind: 'comment',
        text: commentText,
      });
      setCommentText('');
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleSaveCaption = async (e: FormEvent) => {
    e.preventDefault();
    if (savingCaption) return;
    setSavingCaption(true);
    try {
      await updatePhotoCaption(photo.eventId, photo.id, captionDraft);
      setEditingCaption(false);
    } finally {
      setSavingCaption(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?event=${photo.eventId}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${eventName} — Frame by ${photo.guestName}`,
          text: photo.caption || `Captured by ${photo.guestName} on Flick`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D0D0D]/95 backdrop-blur-md flex flex-col lg:flex-row"
      role="dialog"
      aria-modal="true"
      aria-label={`Memory detail by ${photo.guestName}`}
    >
      {/* Left / Main Photography Canvas */}
      <div className="relative flex-1 flex items-center justify-center p-4 sm:p-8 min-h-[50vh] lg:min-h-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail view"
          className="lg:hidden absolute top-4 right-4 z-20 min-h-[44px] min-w-[44px] rounded-full bg-[#171717]/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {totalCount > 1 && (
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous photograph"
            className="absolute left-3 sm:left-6 z-10 min-h-[48px] min-w-[48px] rounded-full bg-[#171717]/80 border border-white/15 text-white flex items-center justify-center hover:bg-[#2A2A2A] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {/* Polaroid Matte Display Frame */}
        <div className="max-h-full max-w-full bg-[#FFFFFF] p-2.5 sm:p-3.5 pb-5 sm:pb-6 rounded-md shadow-2xl flex flex-col items-center">
          <img
            src={photo.imageUrl}
            alt={photo.caption || `Photograph by ${photo.guestName}`}
            referrerPolicy="no-referrer"
            className="max-h-[52vh] lg:max-h-[76vh] w-auto max-w-full object-contain select-none rounded-[2px]"
          />
          <div className="w-full pt-3 px-1 flex items-center justify-between gap-4 text-[#171717]">
            <span className="font-serif italic text-sm truncate">
              {photo.caption || eventName}
            </span>
            <span className="font-mono text-[11px] text-[#777777] shrink-0">
              Frame {currentIndex + 1} / {totalCount}
            </span>
          </div>
        </div>

        {totalCount > 1 && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Next photograph"
            className="absolute right-3 sm:right-6 z-10 min-h-[48px] min-w-[48px] rounded-full bg-[#171717]/80 border border-white/15 text-white flex items-center justify-center hover:bg-[#2A2A2A] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Right Editorial Scrapbook Sidebar */}
      <aside className="w-full lg:w-[380px] xl:w-[420px] bg-[#FFFFFF] dark:bg-[#171717] border-t lg:border-t-0 lg:border-l border-[#E5E5E5] dark:border-[#2B2B2B] flex flex-col max-h-[48vh] lg:max-h-full">
        <div className="px-6 py-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E] truncate">
              {eventName}
            </p>
            <p className="font-serif text-lg font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
              Captured by {photo.guestName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail view"
            className="hidden lg:flex min-h-[40px] min-w-[40px] rounded-xl items-center justify-center text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Timestamp & Metadata */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-[#777777] dark:text-[#9E9E9E]">
            <span>{formatPhotoDate(photo.takenAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatPhotoTime(photo.takenAt)}</span>
            <span aria-hidden="true">·</span>
            <span>Shot #{photo.shotNumber}</span>
          </div>

          {/* Caption Section */}
          <div className="space-y-2 pb-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
                Editorial Caption
              </span>
              {canEdit && !editingCaption && (
                <button
                  type="button"
                  onClick={() => setEditingCaption(true)}
                  className="text-xs text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>{photo.caption ? 'Edit' : 'Add caption'}</span>
                </button>
              )}
            </div>

            {editingCaption ? (
              <form onSubmit={handleSaveCaption} className="space-y-2">
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.CAPTION_MAX}
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  placeholder="Write an italic memory note..."
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-sm text-[#171717] dark:text-[#F5F5F5] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCaption(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-[#777777] hover:text-[#171717] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCaption}
                    className="px-3.5 py-1.5 rounded-lg bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-medium cursor-pointer"
                  >
                    {savingCaption ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="font-serif italic text-base text-[#171717] dark:text-[#F5F5F5] leading-relaxed">
                {photo.caption ? `“${photo.caption}”` : 'Unfiltered 35mm moment.'}
              </p>
            )}
          </div>

          {/* Actions Row */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleHeart()}
              disabled={submittingNote}
              className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                userReaction
                  ? 'bg-[#171717] dark:bg-[#F5F5F5] border-[#171717] dark:border-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717]'
                  : 'bg-[#FAFAFA] dark:bg-[#1E1E1E] border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] hover:bg-[#F5F5F5]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${userReaction ? 'fill-current' : ''}`} />
              <span>{reactions.length > 0 ? reactions.length : 'Appreciate'}</span>
            </button>

            <button
              type="button"
              onClick={() => void onDownload(photo)}
              disabled={downloading}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Saving...' : 'Download'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#F5F5F5] transition-colors cursor-pointer"
            >
              {sharedCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{sharedCopied ? 'Link Copied' : 'Share'}</span>
            </button>

            {canEdit && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete photograph"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#777777] hover:text-[#B91C1C] flex items-center justify-center transition-colors cursor-pointer ml-auto"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {confirmDelete && (
            <div className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#B91C1C]/40 p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs text-[#B91C1C] dark:text-red-400 font-medium">
                Delete permanently?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-[#777777] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void onDelete(photo)}
                  disabled={deleting}
                  className="px-3 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          )}

          {/* Scrapbook Notes / Comments */}
          <div className="space-y-3 pt-2 border-t border-[#E5E5E5] dark:border-[#2B2B2B]">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E]">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Scrapbook Notes ({comments.length})</span>
            </div>

            {comments.length === 0 ? (
              <p className="text-xs text-[#777777] dark:text-[#9E9E9E] italic">
                Leave the first note on this frame.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {comments.map((note) => (
                  <li
                    key={note.id}
                    className="rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] px-3.5 py-2.5 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold text-[#171717] dark:text-[#F5F5F5]">
                        {note.authorName}
                      </p>
                      <p className="text-xs text-[#555555] dark:text-[#CCCCCC] break-words">
                        {note.text}
                      </p>
                    </div>
                    {(isHost || note.authorUid === currentUid) && (
                      <button
                        type="button"
                        onClick={() => void deletePhotoNote(photo.eventId, photo.id, note.id)}
                        aria-label="Remove note"
                        className="text-[#BFC0C0] hover:text-[#171717] dark:hover:text-[#F5F5F5] p-1 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.NOTE_MAX}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a short memory..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs text-[#171717] dark:text-[#F5F5F5] placeholder:text-[#BFC0C0] focus:outline-none focus:border-[#171717] dark:focus:border-[#F5F5F5]"
              />
              <button
                type="submit"
                disabled={submittingNote || !commentText.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Post
              </button>
            </form>
          </div>
        </div>
      </aside>
    </div>
  );
}
