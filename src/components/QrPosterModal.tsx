import { useState } from 'react';
import { Check, Copy, Link2, Printer, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { FlickEvent } from '../types';

interface QrPosterModalProps {
  event: FlickEvent;
  onClose: () => void;
}

export function QrPosterModal({ event, onClose }: QrPosterModalProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}${window.location.pathname}?event=${event.id}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${event.name} — Flick Disposable Camera`,
          text: `Join "${event.name}" on Flick and capture up to ${event.photoLimit} analog frames. Code: ${event.id}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyLink();
  };

  const handlePrintPoster = () => {
    window.print();
  };

  const formattedDate = new Date(`${event.eventDate}T12:00:00`).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <>
      <div
        className="no-print fixed inset-0 z-50 bg-[#171717]/65 backdrop-blur-sm flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-poster-title"
      >
        <div className="w-full max-w-md rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] shadow-2xl overflow-hidden transition-all">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5] dark:border-[#2B2B2B]">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#777777] dark:text-[#9E9E9E]">
                Invite Participants
              </p>
              <h2
                id="qr-poster-title"
                className="font-serif text-xl font-semibold text-[#171717] dark:text-[#F5F5F5]"
              >
                Event QR &amp; Tabletop Sign
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR modal"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#777777] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            {/* Editorial Polaroid Poster Preview */}
            <div className="rounded-xl bg-[#FAFAFA] text-[#171717] p-6 text-center space-y-4 border border-[#E5E5E5]">
              <div className="space-y-1.5">
                <div className="inline-flex items-center justify-center gap-2">
                  <span className="w-5 h-5 rounded-md overflow-hidden border border-[#E5E5E5] bg-[#F7F4EF] shrink-0">
                    <img
                      src="/assets/aistudio/Minimalist_Flick_Camera_Icon_e36ffeb7.png"
                      alt="Flick"
                      className="w-full h-full object-cover scale-[1.32]"
                    />
                  </span>
                  <p className="text-[10px] font-mono tracking-[0.22em] uppercase text-[#777777]">
                    Flick Editorial Camera
                  </p>
                </div>
                <h3 className="font-serif text-2xl font-semibold tracking-tight text-[#171717] text-balance">
                  {event.name}
                </h3>
                <p className="text-xs text-[#777777]">
                  {formattedDate}
                  {event.location ? ` · ${event.location}` : ''} · {event.photoLimit} exposures
                </p>
              </div>

              <div className="inline-flex p-4 rounded-lg bg-[#FFFFFF] border border-[#E5E5E5] shadow-xs">
                <QRCodeSVG
                  value={shareUrl}
                  size={180}
                  bgColor="#FFFFFF"
                  fgColor="#171717"
                  level="M"
                />
              </div>

              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777]">
                  Scan or enter join code
                </p>
                <p className="font-mono text-2xl font-bold tracking-[0.24em] text-[#171717]">
                  {event.id}
                </p>
              </div>
            </div>

            {/* Direct Link Box */}
            <div className="rounded-xl bg-[#F5F5F5] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] px-3.5 py-2.5 flex items-center gap-2.5">
              <Link2 className="w-4 h-4 text-[#777777] shrink-0" />
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Guest invite link"
                onFocus={(e) => e.target.select()}
                className="w-full bg-transparent font-mono text-xs text-[#171717] dark:text-[#F5F5F5] focus:outline-none truncate"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#EAEAEA] dark:hover:bg-[#2B2B2B] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#222222] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#EAEAEA] dark:hover:bg-[#2B2B2B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPoster}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#2E2E2E] dark:hover:bg-[#E5E5E5] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Full-Page Print Poster */}
      <div className="hidden print-only-poster flex-col items-center justify-center text-center p-10 bg-white text-[#171717]">
        <div className="max-w-lg w-full border border-[#171717] rounded-xl p-12 space-y-8">
          <div className="space-y-2.5">
            <div className="inline-flex items-center justify-center gap-2.5">
              <span className="w-7 h-7 rounded-lg overflow-hidden border border-[#E5E5E5] bg-[#F7F4EF] shrink-0">
                <img
                  src="/assets/aistudio/Minimalist_Flick_Camera_Icon_e36ffeb7.png"
                  alt="Flick"
                  className="w-full h-full object-cover scale-[1.32]"
                />
              </span>
              <p className="font-mono text-xs uppercase tracking-[0.26em] text-[#777777]">
                Flick · Disposable Camera
              </p>
            </div>
            <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#171717] text-balance">
              {event.name}
            </h1>
            {event.description && (
              <p className="font-serif italic text-base text-[#555555]">{event.description}</p>
            )}
            <p className="text-sm text-[#777777]">
              {formattedDate}
              {event.location ? ` · ${event.location}` : ''} · {event.photoLimit} exposures per
              guest
            </p>
          </div>

          <div className="inline-flex p-6 bg-white border border-[#E5E5E5] rounded-xl">
            <QRCodeSVG
              value={shareUrl}
              size={270}
              bgColor="#FFFFFF"
              fgColor="#171717"
              level="H"
            />
          </div>

          <div className="space-y-3">
            <p className="text-base font-medium text-[#171717]">
              Point your phone camera at the code to capture shared memories
            </p>
            <div className="pt-2">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#777777]">
                Or enter join code
              </p>
              <p className="font-mono text-4xl font-bold tracking-[0.25em] text-[#171717] mt-1">
                {event.id}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#777777] border-t border-[#E5E5E5] pt-4">
            {event.revealAt
              ? 'No account required · Photos develop & reveal together after the event'
              : 'No account required · Shared editorial gallery included'}
          </p>
        </div>
      </div>
    </>
  );
}
