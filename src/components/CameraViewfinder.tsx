import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Film,
  RefreshCw,
  SwitchCamera,
  Zap,
  ZapOff,
  ZoomIn,
} from 'lucide-react';
import { playShutterSound } from '../lib/audio';
import { captureCleanFilmFrame } from '../lib/cameraEffects';
import { captureAndSavePhoto } from '../lib/eventService';
import type { FlickEvent, FlickGuest } from '../types';

interface CameraViewfinderProps {
  event: FlickEvent;
  guest: FlickGuest;
  consumeInitialStream?: () => MediaStream | null;
  onOpenRoll: () => void;
  onBackToEvent: () => void;
}

export function CameraViewfinder({
  event,
  guest,
  consumeInitialStream,
  onOpenRoll,
  onBackToEvent,
}: CameraViewfinderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const requestIdRef = useRef(0);
  const consumeInitialStreamRef = useRef(consumeInitialStream);
  consumeInitialStreamRef.current = consumeInitialStream;

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [nativeZoomRange, setNativeZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);

  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraAwaitingTap, setCameraAwaitingTap] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [screenFlashActive, setScreenFlashActive] = useState(false);
  const [developingNotice, setDevelopingNotice] = useState(false);
  const [captureError, setCaptureError] = useState('');

  const shotsLeft = Math.max(0, event.photoLimit - guest.shotsTaken);
  const outOfFilm = shotsLeft <= 0;
  const isRevealed =
    event.isUnlocked || (typeof event.revealAt === 'number' && Date.now() >= event.revealAt);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      trackRef.current = null;
    }
  }, []);

  const attachStream = useCallback(async (stream: MediaStream) => {
    streamRef.current = stream;
    const videoTrack = stream.getVideoTracks()[0] || null;
    trackRef.current = videoTrack;

    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => undefined);
    }

    if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
      const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
        zoom?: { min: number; max: number; step?: number };
        torch?: boolean;
      };
      if (caps.zoom && caps.zoom.max > caps.zoom.min) {
        setNativeZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
      } else {
        setNativeZoomRange(null);
      }
      setTorchSupported(Boolean(caps.torch));
    } else {
      setNativeZoomRange(null);
      setTorchSupported(false);
    }

    setZoom(1);
    setCameraError('');
    setCameraAwaitingTap(false);
    setCameraReady(true);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user', initiatedByUser = false) => {
      const currentRequestId = ++requestIdRef.current;
      setCameraError('');
      setCameraReady(false);
      if (initiatedByUser) {
        setCameraAwaitingTap(false);
      }
      stopStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this context. Please open this link directly in Safari or Chrome.',
        );
        return;
      }

      // Check browser permission status first when supported so if state is 'prompt' on auto-mount
      // we still prompt, and if the browser suppresses non-gesture prompts we surface a direct tap CTA
      let shouldShowTapFallback = false;
      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({ name: 'camera' as PermissionName });
          if (perm.state === 'prompt' && !initiatedByUser) {
            shouldShowTapFallback = true;
          }
        }
      } catch {
        // Safari/Firefox may throw on PermissionName 'camera'; proceed directly to getUserMedia
      }

      const slowPromptTimer = window.setTimeout(() => {
        if (requestIdRef.current === currentRequestId) {
          setCameraAwaitingTap(true);
        }
      }, shouldShowTapFallback ? 350 : 1200);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });

        window.clearTimeout(slowPromptTimer);

        if (requestIdRef.current !== currentRequestId) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        await attachStream(stream);
      } catch (err) {
        window.clearTimeout(slowPromptTimer);
        if (requestIdRef.current !== currentRequestId) return;

        const errName = err instanceof Error ? err.name : '';
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          errName === 'SecurityError' ||
          msg.includes('permission') ||
          msg.includes('denied') ||
          msg.includes('not allowed')
        ) {
          setCameraError(
            'Camera permission is required to capture exposures. Tap Allow Camera Access below, or enable Camera in your browser settings.',
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError('No camera was detected on this device.');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setCameraError(
            'Your camera is currently in use by another app or tab. Close it and tap Retry Camera.',
          );
        } else {
          setCameraError('Could not access camera hardware on this device.');
        }
      }
    },
    [attachStream, stopStream],
  );

  useEffect(() => {
    const prewarmed =
      facingMode === 'environment' ? consumeInitialStreamRef.current?.() ?? null : null;
    if (prewarmed && prewarmed.getVideoTracks().some((t) => t.readyState === 'live')) {
      void attachStream(prewarmed);
    } else {
      if (prewarmed) {
        prewarmed.getTracks().forEach((track) => track.stop());
      }
      void startCamera(facingMode, false);
    }
    return () => {
      requestIdRef.current += 1;
      stopStream();
    };
  }, [facingMode, attachStream, startCamera, stopStream]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !nativeZoomRange) return;

    const clampedNative = Math.min(nativeZoomRange.max, Math.max(nativeZoomRange.min, zoom));
    track
      .applyConstraints({
        advanced: [{ zoom: clampedNative } as MediaTrackConstraintSet],
      })
      .catch(() => undefined);
  }, [zoom, nativeZoomRange]);

  const handleToggleCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleSnap = async () => {
    if (capturing || outOfFilm || !cameraReady || !videoRef.current) return;

    setCaptureError('');
    setCapturing(true);

    try {
      const track = trackRef.current;
      if (flashEnabled && torchSupported && track && facingMode === 'environment') {
        try {
          await track.applyConstraints({
            advanced: [{ torch: true } as MediaTrackConstraintSet],
          });
          await new Promise((r) => window.setTimeout(r, 140));
        } catch {
          // Ignore torch errors
        }
      }

      setScreenFlashActive(true);
      playShutterSound();

      const cssZoomForCrop = nativeZoomRange ? 1 : zoom;
      const frame = await captureCleanFilmFrame(
        videoRef.current,
        cssZoomForCrop,
        facingMode === 'user',
      );

      if (flashEnabled && torchSupported && track && facingMode === 'environment') {
        track
          .applyConstraints({
            advanced: [{ torch: false } as MediaTrackConstraintSet],
          })
          .catch(() => undefined);
      }

      window.setTimeout(() => setScreenFlashActive(false), flashEnabled ? 220 : 120);

      await captureAndSavePhoto({
        eventId: event.id,
        guestUid: guest.guestUid,
        guestName: guest.displayName,
        blob: frame.blob,
        fallbackDataUrl: frame.fallbackDataUrl,
        aspectRatio: frame.aspectRatio,
        takenAt: Date.now(),
      });

      // Strict blind capture: brief confirmation toast only, never preview photo before reveal
      setDevelopingNotice(true);
      window.setTimeout(() => {
        setDevelopingNotice(false);
      }, 2200);
    } catch (err) {
      setScreenFlashActive(false);
      setCaptureError(err instanceof Error ? err.message : 'Failed to save exposure.');
    } finally {
      setCapturing(false);
    }
  };

  const cssPreviewScale = nativeZoomRange ? 1 : zoom;
  const previewTransform =
    facingMode === 'user'
      ? `scaleX(-1) scale(${cssPreviewScale})`
      : `scale(${cssPreviewScale})`;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {/* Top Minimal Editorial Strip */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToEvent}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Event Scrapbook</span>
        </button>

        <button
          type="button"
          onClick={onOpenRoll}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] text-xs font-medium text-[#171717] dark:text-[#F5F5F5] inline-flex items-center gap-2 hover:bg-[#F5F5F5] dark:hover:bg-[#222222] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Film className="w-3.5 h-3.5 text-[#777777]" />
          <span>{isRevealed ? 'View Gallery' : 'Developing Roll'}</span>
        </button>
      </div>

      {/* Polaroid-Inspired Monochrome Camera Frame */}
      <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#171717] border border-[#E5E5E5] dark:border-[#2B2B2B] p-3 sm:p-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.18)] space-y-4">
        {/* Top Metadata Window */}
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#777777] dark:text-[#9E9E9E] truncate">
              Shooting as {guest.displayName}
            </p>
            <h2 className="font-serif text-lg sm:text-xl font-semibold text-[#171717] dark:text-[#F5F5F5] truncate">
              {event.name}
            </h2>
          </div>

          <div className="shrink-0 px-3 py-1.5 rounded-lg bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717]">
            <span className="font-mono text-xs font-semibold tracking-tight">
              {shotsLeft} / {event.photoLimit} left
            </span>
          </div>
        </div>

          {/* Central Viewfinder Window */}
        <div className="relative aspect-[3/4] sm:aspect-[4/3] w-full rounded-lg bg-[#0D0D0D] border border-[#E5E5E5] dark:border-[#2B2B2B] overflow-hidden select-none">
          {!cameraError ? (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              style={{ transform: previewTransform }}
              className="w-full h-full object-cover transition-transform duration-100 ease-out"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-4 bg-[#171717]">
              <div className="w-14 h-14 rounded-2xl bg-[#262626] border border-[#BFC0C0]/25 flex items-center justify-center text-[#FFFFFF]">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <p className="font-serif text-lg font-semibold text-[#FFFFFF]">
                  Camera Permission Needed
                </p>
                <p className="text-xs text-[#BFC0C0] leading-relaxed">{cameraError}</p>
              </div>
              <button
                type="button"
                onClick={() => void startCamera(facingMode, true)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#171717] text-xs font-semibold flex items-center gap-2 hover:bg-[#F5F5F5] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Allow Camera Access</span>
              </button>
            </div>
          )}

          {/* Explicit Permission / Initializing Overlay while waiting on browser popup */}
          {!cameraReady && !cameraError && !outOfFilm && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-4 bg-[#171717]/92 backdrop-blur-xs">
              <div className="w-14 h-14 rounded-2xl bg-[#262626] border border-[#BFC0C0]/25 flex items-center justify-center text-[#FFFFFF]">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <p className="font-serif text-lg font-semibold text-[#FFFFFF]">
                  {cameraAwaitingTap ? 'Allow Camera Access' : 'Requesting Camera Permission...'}
                </p>
                <p className="text-xs text-[#BFC0C0] leading-relaxed">
                  {cameraAwaitingTap
                    ? 'Tap below to open the camera permission prompt and start capturing frames.'
                    : 'Please accept the camera prompt in your browser to load the viewfinder.'}
                </p>
              </div>
              {cameraAwaitingTap && (
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode, true)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#171717] text-xs font-semibold flex items-center gap-2 hover:bg-[#F5F5F5] transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Enable Camera</span>
                </button>
              )}
            </div>
          )}

          {/* Minimal Optical Framing Reticle */}
          {cameraReady && !cameraError && (
            <div className="pointer-events-none absolute inset-4 border border-white/20 rounded-md">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6">
                <span className="absolute top-1/2 left-0 right-0 h-px bg-white/40" />
                <span className="absolute left-1/2 top-0 bottom-0 w-px bg-white/40" />
              </div>
            </div>
          )}

          {/* Shutter / Flash Burst Overlay */}
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
              screenFlashActive
                ? flashEnabled
                  ? 'opacity-95 bg-white'
                  : 'opacity-75 bg-black'
                : 'opacity-0 bg-transparent'
            }`}
          />

          {/* Blind Capture Developing Notice */}
          {developingNotice && (
            <div className="pointer-events-none absolute inset-x-4 top-4 flex justify-center">
              <div className="px-4 py-2.5 rounded-xl bg-[#171717]/90 backdrop-blur-md border border-white/20 text-[#FFFFFF] text-xs font-medium flex items-center gap-2 shadow-xl">
                <Check className="w-4 h-4 text-[#BFC0C0] shrink-0" />
                <span>
                  {isRevealed
                    ? 'Developing... saved to gallery!'
                    : 'Developing... saved to roll!'}
                </span>
              </div>
            </div>
          )}

          {/* Roll Complete Curtain */}
          {outOfFilm && (
            <div className="absolute inset-0 bg-[#171717]/92 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#BFC0C0]">
                Roll Complete · {event.photoLimit} / {event.photoLimit}
              </p>
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#FFFFFF] text-balance">
                Every frame on this roll has been captured.
              </h3>
              <p className="text-xs text-[#BFC0C0] max-w-xs leading-relaxed">
                {isRevealed
                  ? 'All captured frames are ready inside the shared scrapbook gallery.'
                  : 'Your exposures are safely sealed until the event reveal time.'}
              </p>
              <button
                type="button"
                onClick={onOpenRoll}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#171717] text-xs font-semibold hover:bg-[#F5F5F5] transition-colors cursor-pointer"
              >
                {isRevealed ? 'Open Memory Gallery' : 'View Developing Roll'}
              </button>
            </div>
          )}

          {/* Smooth Zoom Slider */}
          {!outOfFilm && !cameraError && (
            <div className="absolute inset-x-4 bottom-3 bg-[#171717]/75 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2 flex items-center gap-3">
              <ZoomIn className="w-4 h-4 text-[#BFC0C0] shrink-0" />
              <input
                type="range"
                aria-label="Camera zoom"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="flick-zoom-slider flex-1"
              />
              <span className="font-mono text-xs font-semibold text-[#FFFFFF] w-11 text-right shrink-0">
                {zoom.toFixed(1)}x
              </span>
            </div>
          )}
        </div>

        {/* Polaroid Chin / Minimal Black & Silver Shutter Controls */}
        <div className="pt-2 pb-1 px-2 space-y-3">
          {captureError && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-red-400 text-center font-medium">
              {captureError}
            </p>
          )}

          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setFlashEnabled((prev) => !prev)}
              aria-pressed={flashEnabled}
              className={`min-h-[48px] min-w-[88px] px-3.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                flashEnabled
                  ? 'bg-[#171717] dark:bg-[#F5F5F5] border-[#171717] dark:border-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717]'
                  : 'bg-[#FAFAFA] dark:bg-[#1E1E1E] border-[#E5E5E5] dark:border-[#2B2B2B] text-[#777777] dark:text-[#9E9E9E] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
              }`}
            >
              {flashEnabled ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
              <span>{flashEnabled ? 'Flash On' : 'Flash Off'}</span>
            </button>

            {/* Tactile Circular Monochrome Shutter Button */}
            <button
              type="button"
              onClick={() => void handleSnap()}
              disabled={capturing || outOfFilm || !cameraReady}
              aria-label="Capture exposure"
              className="relative w-[76px] h-[76px] rounded-full bg-[#FAFAFA] dark:bg-[#1E1E1E] border-2 border-[#BFC0C0] flex items-center justify-center active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-transform cursor-pointer shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#171717]"
            >
              <span
                className={`w-[58px] h-[58px] rounded-full transition-all duration-150 ${
                  capturing
                    ? 'bg-[#BFC0C0] scale-90'
                    : 'bg-[#171717] dark:bg-[#F5F5F5] hover:scale-[0.97]'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={handleToggleCamera}
              aria-label="Switch front or rear camera"
              className="min-h-[48px] min-w-[88px] px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#1E1E1E] border border-[#E5E5E5] dark:border-[#2B2B2B] text-[#171717] dark:text-[#F5F5F5] text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-[#F5F5F5] dark:hover:bg-[#262626] transition-colors cursor-pointer whitespace-nowrap"
            >
              <SwitchCamera className="w-4 h-4 text-[#777777]" />
              <span>{facingMode === 'environment' ? 'Rear' : 'Front'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
