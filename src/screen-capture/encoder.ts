/**
 * Image encoding utilities for screen capture
 */

import sharp from 'sharp';
import pixelmatch from 'pixelmatch';

/**
 * Convert PNG buffer to JPEG and encode as base64 data URL
 *
 * @param pngBuffer - Raw PNG image buffer from screenshot
 * @param width - Target width (maintains aspect ratio)
 * @param quality - JPEG quality (0-100)
 * @returns Base64 data URL (data:image/jpeg;base64,...)
 */
export async function imageToBase64DataUrl(
  pngBuffer: Buffer,
  width: number,
  quality: number
): Promise<string> {
  const jpeg = await sharp(pngBuffer)
    .resize(width, null, { fit: 'inside' }) // Resize, maintain aspect ratio
    .jpeg({ quality }) // Convert to JPEG with specified quality
    .toBuffer();

  const base64 = jpeg.toString('base64');
  return `data:image/jpeg;base64,${base64}`;
}

/**
 * Get image dimensions from buffer
 */
export async function getImageDimensions(
  imageBuffer: Buffer
): Promise<{ width: number; height: number }> {
  const metadata = await sharp(imageBuffer).metadata();
  return {
    width: metadata.width || 0,
    height: metadata.height || 0,
  };
}

/**
 * Compare two frames and return the percentage of pixels changed
 *
 * @param prevFrame - Previous frame buffer (PNG)
 * @param currFrame - Current frame buffer (PNG)
 * @param comparisonWidth - Width to resize frames to for comparison (default 320px for efficiency)
 * @returns Percentage of pixels changed (0-100)
 */
export async function compareFrames(
  prevFrame: Buffer,
  currFrame: Buffer,
  comparisonWidth: number = 320
): Promise<number> {
  try {
    // Resize both frames to comparison size and convert to raw RGBA
    const [prevRaw, currRaw] = await Promise.all([
      sharp(prevFrame)
        .resize(comparisonWidth, null, { fit: 'inside' })
        .raw()
        .ensureAlpha() // Ensure RGBA format
        .toBuffer({ resolveWithObject: true }),
      sharp(currFrame)
        .resize(comparisonWidth, null, { fit: 'inside' })
        .raw()
        .ensureAlpha()
        .toBuffer({ resolveWithObject: true }),
    ]);

    // Ensure dimensions match (they should after same resize)
    if (prevRaw.info.width !== currRaw.info.width || prevRaw.info.height !== currRaw.info.height) {
      // If dimensions don't match, frames are definitely different
      return 100;
    }

    const { width, height } = prevRaw.info;
    const totalPixels = width * height;

    // Use pixelmatch to compare frames
    // threshold: 0.1 is good for ignoring minor variations
    // includeAA: false for speed (we don't need anti-aliasing detection)
    const diffPixels = pixelmatch(
      new Uint8Array(prevRaw.data),
      new Uint8Array(currRaw.data),
      null, // We don't need the diff output
      width,
      height,
      {
        threshold: 0.1, // Sensitivity (0-1), lower = more sensitive
        includeAA: false, // Skip anti-aliasing detection for speed
      }
    );

    // Calculate percentage changed
    const percentageChanged = (diffPixels / totalPixels) * 100;
    return percentageChanged;
  } catch (error) {
    // If comparison fails, assume frames are different
    console.error('Frame comparison error:', error);
    return 100;
  }
}
