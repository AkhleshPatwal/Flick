export async function compressImageFileToDataUrl(
  file: File,
  maxEdge = 1200,
  quality = 0.78,
  maxChars = 280000,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxEdge) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxEdge) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }

    // Apply subtle editorial monochrome conversion for cohesive cover/avatar aesthetic
    ctx.filter = 'grayscale(100%) contrast(1.06)';
    ctx.drawImage(img, 0, 0, width, height);

    let q = quality;
    let dataUrl = canvas.toDataURL('image/jpeg', q);
    while (dataUrl.length > maxChars && q > 0.35) {
      q -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', q);
    }

    if (dataUrl.length > maxChars) {
      throw new Error('Image is too large even after compression. Please pick a smaller image.');
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
