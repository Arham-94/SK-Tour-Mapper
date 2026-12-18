export const THUMBNAIL_WIDTH = 1280;
export const THUMBNAIL_HEIGHT = 720;
const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const MAX_INPUT_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_OUTPUT_BYTES = 500 * 1024; // 500 KB

export interface CropParams {
  /** Normalized horizontal pan in [-1, 1] where 0 is centered */
  panX: number;
  /** Normalized vertical pan in [-1, 1] where 0 is centered */
  panY: number;
  /** Zoom factor >= 1 */
  zoom: number;
}

export interface CroppedThumbnailResult {
  dataUrl: string;
  byteSize: number;
  format: "webp" | "jpeg";
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.ceil((base64.length * 3) / 4);
}

export function validateThumbnailFile(file: File): void {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Thumbnail must be a PNG, JPG, or WebP image.");
  }
  if (file.size === 0) {
    throw new Error("Selected image file is empty.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("Thumbnail file size must be 3 MB or less.");
  }
}

export async function loadThumbnailSource(file: File): Promise<{
  objectUrl: string;
  width: number;
  height: number;
}> {
  validateThumbnailFile(file);
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Could not decode image file. Try another image."));
      image.src = objectUrl;
    });
    return {
      objectUrl,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Computes cover-scaled dimensions and clamped draw offsets for any 16:9 viewport
 * so the interactive preview and 1280x720 canvas export match identically.
 */
export function computeCoverDrawRect(
  imgWidth: number,
  imgHeight: number,
  boxWidth: number,
  boxHeight: number,
  crop: CropParams
): {
  drawW: number;
  drawH: number;
  maxShiftX: number;
  maxShiftY: number;
  destX: number;
  destY: number;
} {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const zoom = Math.max(1, Math.min(4, crop.zoom));
  const panX = Math.max(-1, Math.min(1, crop.panX));
  const panY = Math.max(-1, Math.min(1, crop.panY));

  const baseScale = Math.max(boxWidth / safeImgW, boxHeight / safeImgH);
  const drawW = safeImgW * baseScale * zoom;
  const drawH = safeImgH * baseScale * zoom;
  const maxShiftX = Math.max(0, (drawW - boxWidth) / 2);
  const maxShiftY = Math.max(0, (drawH - boxHeight) / 2);

  const destX = (boxWidth - drawW) / 2 + panX * maxShiftX;
  const destY = (boxHeight - drawH) / 2 + panY * maxShiftY;

  return { drawW, drawH, maxShiftX, maxShiftY, destX, destY };
}

/**
 * Exports a 1280x720 WebP (with JPEG fallback) under 500 KB from a source image URL + crop parameters.
 */
export async function exportCroppedThumbnail(
  sourceUrl: string,
  crop: CropParams
): Promise<CroppedThumbnailResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image for cropping."));
    image.src = sourceUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = THUMBNAIL_WIDTH;
  canvas.height = THUMBNAIL_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context is unavailable.");
  }

  ctx.fillStyle = "#080d1d";
  ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const rect = computeCoverDrawRect(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    THUMBNAIL_WIDTH,
    THUMBNAIL_HEIGHT,
    crop
  );
  ctx.drawImage(img, rect.destX, rect.destY, rect.drawW, rect.drawH);

  const qualities = [0.85, 0.78, 0.7, 0.62, 0.52, 0.42];
  const probeWebp = canvas.toDataURL("image/webp", 0.85);
  const supportsWebp = probeWebp.startsWith("data:image/webp");
  const mime = supportsWebp ? "image/webp" : "image/jpeg";
  const format: "webp" | "jpeg" = supportsWebp ? "webp" : "jpeg";

  let chosen = supportsWebp ? probeWebp : canvas.toDataURL("image/jpeg", 0.85);
  let byteSize = estimateDataUrlBytes(chosen);

  for (let i = 0; i < qualities.length; i++) {
    const candidate =
      i === 0 && mime === "image/webp"
        ? probeWebp
        : canvas.toDataURL(mime, qualities[i]);
    const size = estimateDataUrlBytes(candidate);
    chosen = candidate;
    byteSize = size;
    if (size <= MAX_OUTPUT_BYTES) {
      break;
    }
  }

  if (byteSize > MAX_OUTPUT_BYTES) {
    throw new Error(
      "Compressed thumbnail still exceeded 500 KB. Please choose a simpler image or zoom differently."
    );
  }

  return { dataUrl: chosen, byteSize, format };
}
