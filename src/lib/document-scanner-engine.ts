/**
 * Free, Open-Source Client-Side Document Scanning Engine
 * Provides:
 * 1. Projective 4-Point Homography Matrix Computation
 * 2. Bilinear-Interpolated High-Resolution Perspective Dewarping
 * 3. Document Scan Enhancement (Paper Whitening, Adaptive Contrast & Text Sharpening)
 * 4. Laplacian Blur / Quality Analyzer
 */

export interface Point {
  x: number;
  y: number;
}

export interface QuadCorners {
  topLeft: Point;
  topRight: Point;
  bottomRight: Point;
  bottomLeft: Point;
}

// Standard ID-1 card (ISO/IEC 7810 ID-1: 85.60mm x 53.98mm ~ 1.5858 aspect ratio)
export const ID_CARD_ASPECT_RATIO = 85.6 / 53.98; // ~1.58577
export const TARGET_SCAN_WIDTH = 1200;
export const TARGET_SCAN_HEIGHT = Math.round(TARGET_SCAN_WIDTH / ID_CARD_ASPECT_RATIO); // 757px

/**
 * Computes 3x3 Projective Transformation (Homography) Matrix mapping src to dst.
 * Uses Gaussian elimination to solve the 8 linear equations.
 */
export function getHomographyMatrix(src: Point[], dst: Point[]): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;

    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);

    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) {
        maxRow = k;
      }
    }
    const tempA = A[i];
    A[i] = A[maxRow];
    A[maxRow] = tempA;

    const tempB = b[i];
    b[i] = b[maxRow];
    b[maxRow] = tempB;

    for (let k = i + 1; k < n; k++) {
      const c = -A[k][i] / A[i][i];
      for (let j = i; j < n; j++) {
        if (i === j) {
          A[k][j] = 0;
        } else {
          A[k][j] += c * A[i][j];
        }
      }
      b[k] += c * b[i];
    }
  }

  // Back substitution
  const h = new Array(8);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * h[j];
    }
    h[i] = sum / A[i][i];
  }

  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/**
 * Warps a 4-corner quadrilateral from source ImageData into a rectified, straightened
 * rectangular canvas using bilinear interpolation and homography projection.
 */
export function warpPerspective(
  srcData: ImageData,
  corners: QuadCorners,
  targetWidth: number = TARGET_SCAN_WIDTH,
  targetHeight: number = TARGET_SCAN_HEIGHT
): ImageData {
  const srcW = srcData.width;
  const srcH = srcData.height;
  const srcPixels = srcData.data;

  // Destination coordinates: [TL, TR, BR, BL]
  const dstPts: Point[] = [
    { x: 0, y: 0 },
    { x: targetWidth, y: 0 },
    { x: targetWidth, y: targetHeight },
    { x: 0, y: targetHeight },
  ];

  // Source corners: [TL, TR, BR, BL]
  const srcPts: Point[] = [
    corners.topLeft,
    corners.topRight,
    corners.bottomRight,
    corners.bottomLeft,
  ];

  // Inverse mapping matrix: transforms destination (u, v) -> source (x, y)
  const H_inv = getHomographyMatrix(dstPts, srcPts);

  const outData = new ImageData(targetWidth, targetHeight);
  const outPixels = outData.data;

  const h0 = H_inv[0], h1 = H_inv[1], h2 = H_inv[2];
  const h3 = H_inv[3], h4 = H_inv[4], h5 = H_inv[5];
  const h6 = H_inv[6], h7 = H_inv[7]; // h8 = 1

  for (let y = 0; y < targetHeight; y++) {
    const rowOffset = y * targetWidth * 4;
    for (let x = 0; x < targetWidth; x++) {
      const w = h6 * x + h7 * y + 1;
      const sx = (h0 * x + h1 * y + h2) / w;
      const sy = (h3 * x + h4 * y + h5) / w;

      const outIdx = rowOffset + x * 4;

      if (sx >= 0 && sx < srcW - 1 && sy >= 0 && sy < srcH - 1) {
        const x0 = sx | 0;
        const y0 = sy | 0;
        const x1 = x0 + 1;
        const y1 = y0 + 1;

        const fx = sx - x0;
        const fy = sy - y0;

        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = (y0 * srcW + x1) * 4;
        const i01 = (y1 * srcW + x0) * 4;
        const i11 = (y1 * srcW + x1) * 4;

        outPixels[outIdx]     = w00 * srcPixels[i00]     + w10 * srcPixels[i10]     + w01 * srcPixels[i01]     + w11 * srcPixels[i11];
        outPixels[outIdx + 1] = w00 * srcPixels[i00 + 1] + w10 * srcPixels[i10 + 1] + w01 * srcPixels[i01 + 1] + w11 * srcPixels[i11 + 1];
        outPixels[outIdx + 2] = w00 * srcPixels[i00 + 2] + w10 * srcPixels[i10 + 2] + w01 * srcPixels[i01 + 2] + w11 * srcPixels[i11 + 2];
        outPixels[outIdx + 3] = 255;
      } else {
        // Transparent / black outside bounds
        outPixels[outIdx + 3] = 255;
      }
    }
  }

  return outData;
}

/**
 * Applies document scanner post-processing:
 * - Whitens plastic/paper background
 * - Enhances contrast so text is razor-sharp
 * - Preserves vibrant color for photos, state seals, and signatures
 */
export function enhanceDocumentImage(imageData: ImageData): ImageData {
  const pixels = imageData.data;
  const len = pixels.length;

  // 1. Sample luminance to compute white and black points
  let minL = 255;
  let maxL = 0;
  const sampleStep = 16 * 4;

  for (let i = 0; i < len; i += sampleStep) {
    const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }

  // Protect against uniform or extreme images
  const whitePoint = Math.min(255, Math.max(160, maxL));
  const blackPoint = Math.max(0, Math.min(90, minL + 5));
  const range = Math.max(whitePoint - blackPoint, 50);

  // 2. Apply selective contrast enhancement and paper whitening
  for (let i = 0; i < len; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Normalized stretched luminance [0, 1]
    const norm = Math.min(1, Math.max(0, (lum - blackPoint) / range));
    // S-curve slight contrast boost
    const enhancedLum = Math.pow(norm, 0.92) * 255;

    const scale = lum > 5 ? enhancedLum / lum : 1;

    // Apply color boost to keep portraits natural while whitening bright card background
    pixels[i]     = Math.min(255, Math.max(0, r * scale));
    pixels[i + 1] = Math.min(255, Math.max(0, g * scale));
    pixels[i + 2] = Math.min(255, Math.max(0, b * scale));
  }

  return imageData;
}

/**
 * Computes image sharpness score using Laplacian operator variance.
 * Score > 35 = Good/Sharp, Score < 18 = Noticeably Blurry.
 */
export function calculateSharpnessScore(imageData: ImageData): number {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;

  // Downsample to max 400px width for fast calculation
  const step = Math.max(1, Math.floor(width / 300));
  let count = 0;
  let sum = 0;
  let sumSq = 0;

  for (let y = step; y < height - step; y += step) {
    const row = y * width;
    for (let x = step; x < width - step; x += step) {
      const idx = (row + x) * 4;
      const lumCenter = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];

      const idxTop = ((y - step) * width + x) * 4;
      const lumTop = 0.299 * data[idxTop] + 0.587 * data[idxTop + 1] + 0.114 * data[idxTop + 2];

      const idxBottom = ((y + step) * width + x) * 4;
      const lumBottom = 0.299 * data[idxBottom] + 0.587 * data[idxBottom + 1] + 0.114 * data[idxBottom + 2];

      const idxLeft = (row + (x - step)) * 4;
      const lumLeft = 0.299 * data[idxLeft] + 0.587 * data[idxLeft + 1] + 0.114 * data[idxLeft + 2];

      const idxRight = (row + (x + step)) * 4;
      const lumRight = 0.299 * data[idxRight] + 0.587 * data[idxRight + 1] + 0.114 * data[idxRight + 2];

      // Discrete Laplacian: 4*center - top - bottom - left - right
      const lap = Math.abs(4 * lumCenter - (lumTop + lumBottom + lumLeft + lumRight));
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  return variance;
}
