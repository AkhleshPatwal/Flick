export interface CapturedFrame {
  blob: Blob;
  fallbackDataUrl: string;
  aspectRatio: number;
}

/**
 * Captures a clean, full-frame photo from the live video stream without any
 * baked-in borders, Polaroid frames, or date stamps. Applies only subtle,
 * natural warm 90s film color grading.
 */
export async function captureCleanFilmFrame(
  video: HTMLVideoElement,
  cssZoomFactor: number,
  isFrontCamera: boolean,
): Promise<CapturedFrame> {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;

  // Crop proportionally when CSS fallback zoom (> 1.0x) is active
  const safeZoom = Math.max(1, Math.min(3, cssZoomFactor));
  const cropW = Math.round(vw / safeZoom);
  const cropH = Math.round(vh / safeZoom);
  const sx = Math.round((vw - cropW) / 2);
  const sy = Math.round((vh - cropH) / 2);

  // Full-resolution canvas (cap longest edge at 1920px for crisp printing & fast upload)
  const maxEdge = 1920;
  const scale = Math.min(1, maxEdge / Math.max(cropW, cropH));
  const targetW = Math.max(1, Math.round(cropW * scale));
  const targetH = Math.max(1, Math.round(cropH * scale));
  const rawAspect = targetW / targetH;
  const aspectRatio = Number(Math.max(0.4, Math.min(2.5, rawAspect)).toFixed(3));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image capture canvas.');
  }

  ctx.save();
  // Subtle, natural warm film tone without borders or date overlays
  ctx.filter = 'contrast(1.04) saturate(1.07) sepia(0.07) brightness(1.01)';

  if (isFrontCamera) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }

  ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, targetW, targetH);
  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('Failed to encode captured photo.'));
        }
      },
      'image/jpeg',
      0.9,
    );
  });

  const fbMaxEdge = 1080;
  const fbScale = Math.min(1, fbMaxEdge / Math.max(targetW, targetH));
  const fbW = Math.max(1, Math.round(targetW * fbScale));
  const fbH = Math.max(1, Math.round(targetH * fbScale));
  const fbCanvas = document.createElement('canvas');
  fbCanvas.width = fbW;
  fbCanvas.height = fbH;
  const fbCtx = fbCanvas.getContext('2d');
  if (fbCtx) {
    fbCtx.drawImage(canvas, 0, 0, fbW, fbH);
  }
  const fallbackDataUrl = fbCanvas.toDataURL('image/jpeg', 0.72);

  return { blob, fallbackDataUrl, aspectRatio };
}
