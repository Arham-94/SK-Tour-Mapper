const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_WIDTH_PX = 1000;

/**
 * Validates and compresses an image file client-side to at most 1000px width
 * using WebP (or JPEG fallback) and returns a data URL.
 */
export async function processTournamentThumbnail(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Thumbnail must be a PNG, JPG, or WebP image.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("Thumbnail file size must be 3 MB or less.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Could not decode image file."));
      image.src = objectUrl;
    });

    const scale = img.width > MAX_WIDTH_PX ? MAX_WIDTH_PX / img.width : 1;
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context is unavailable.");
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const webpUrl = canvas.toDataURL("image/webp", 0.84);
    if (webpUrl.startsWith("data:image/webp")) {
      return webpUrl;
    }
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
