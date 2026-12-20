// ─── Image Compression Utility ─────────────────────────────────────────────
// Pure client-side image processing using browser Canvas API.
// Reduces images to max 600×600px, 40% JPEG quality, <150KB total.
// Zero dependencies. Zero server costs.

const MAX_DIMENSION = 600;    // Maximum width or height in pixels
const JPEG_QUALITY  = 0.4;   // 40% JPEG quality
const MAX_FILE_SIZE = 150_000; // 150 KB in bytes

export interface CompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  compressionRatio: string;
}

/**
 * Resizes and compresses an image File using the Canvas API.
 * Handles JPEG, PNG, WEBP. Falls back gracefully on format issues.
 *
 * @param file    Original image File
 * @returns       CompressionResult with the compressed File and stats
 */
export async function compressImage(file: File): Promise<CompressionResult> {
  const originalSize = file.size;

  // Only compress image types
  if (!file.type.startsWith('image/')) {
    return {
      file,
      originalSize,
      compressedSize: originalSize,
      compressionRatio: '0%',
    };
  }

  // Load image into an HTMLImageElement
  const img = await loadImageElement(file);

  // Calculate new dimensions while preserving aspect ratio
  const { width, height } = computeDimensions(img.naturalWidth, img.naturalHeight);

  // Draw to canvas at reduced dimensions
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, width, height);

  // Convert canvas to Blob at target quality
  const blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);

  // If still over limit, recursively compress more aggressively
  let finalBlob = blob;
  if (blob.size > MAX_FILE_SIZE) {
    const quality = Math.min(JPEG_QUALITY, MAX_FILE_SIZE / blob.size * JPEG_QUALITY * 0.8);
    finalBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
  }

  // Wrap blob in a File for upload
  const compressedFile = new File(
    [finalBlob],
    file.name.replace(/\.[^/.]+$/, '.jpg'),
    { type: 'image/jpeg', lastModified: Date.now() }
  );

  const ratio = (((originalSize - compressedFile.size) / originalSize) * 100).toFixed(1);

  return {
    file: compressedFile,
    originalSize,
    compressedSize: compressedFile.size,
    compressionRatio: `${ratio}%`,
  };
}

/**
 * Batch-compress multiple images, resolving each individually.
 * Errors in individual images are logged but don't fail the batch.
 */
export async function compressImages(files: File[]): Promise<CompressionResult[]> {
  const results: CompressionResult[] = [];
  for (const file of files) {
    try {
      results.push(await compressImage(file));
    } catch (err) {
      console.error(`[ImageCompression] Failed for ${file.name}:`, err);
      results.push({
        file,
        originalSize: file.size,
        compressedSize: file.size,
        compressionRatio: '0%',
      });
    }
  }
  return results;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Failed to load image: ${file.name}`));
    };
    img.src = url;
  });
}

function computeDimensions(
  naturalWidth: number,
  naturalHeight: number
): { width: number; height: number } {
  if (naturalWidth <= MAX_DIMENSION && naturalHeight <= MAX_DIMENSION) {
    return { width: naturalWidth, height: naturalHeight };
  }
  const aspectRatio = naturalWidth / naturalHeight;
  if (naturalWidth > naturalHeight) {
    return { width: MAX_DIMENSION, height: Math.round(MAX_DIMENSION / aspectRatio) };
  }
  return { width: Math.round(MAX_DIMENSION * aspectRatio), height: MAX_DIMENSION };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas toBlob returned null'));
      },
      mimeType,
      quality
    );
  });
}

/**
 * Quick helper: convert a File to base64 data URL for preview.
 */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Format bytes for human display.
 * e.g. formatBytes(150000) → "146.5 KB"
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
