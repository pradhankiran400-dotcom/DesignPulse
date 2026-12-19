export interface CompressOptions {
  maxWidth: number;
  quality?: number;
}

/**
 * Compress an image File client-side via Canvas into WebP (falling back to JPEG).
 */
export async function compressImage(
  file: File,
  { maxWidth, quality = 0.82 }: CompressOptions
): Promise<{ blob: Blob; ext: "webp" | "jpg"; contentType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return {
      blob: file,
      ext: file.type.includes("webp") ? "webp" : "jpg",
      contentType: file.type || "image/jpeg",
    };
  }

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  const webpBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality)
  );
  if (webpBlob && webpBlob.size > 0) {
    return { blob: webpBlob, ext: "webp", contentType: "image/webp" };
  }

  const jpegBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality)
  );
  if (jpegBlob && jpegBlob.size > 0) {
    return { blob: jpegBlob, ext: "jpg", contentType: "image/jpeg" };
  }

  return {
    blob: file,
    ext: file.type.includes("webp") ? "webp" : "jpg",
    contentType: file.type || "image/jpeg",
  };
}
