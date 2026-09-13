import type ScanbotSDKType from 'scanbot-web-sdk/ui';
import type { SBDocument } from 'scanbot-web-sdk/@types/ui2/document/model/sb-document';
import type { SBPage } from 'scanbot-web-sdk/@types/ui2/document/model/sb-page';

let scanbotInstance: ScanbotSDKType | null = null;
let initPromise: Promise<ScanbotSDKType> | null = null;

/**
 * Initializes and returns the Scanbot Web SDK singleton instance.
 * Safe for client-side use only.
 */
export async function getScanbotSDK(): Promise<ScanbotSDKType | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  if (scanbotInstance) {
    return scanbotInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      // Dynamically load Scanbot SDK with UI components (ScanbotSDK.ui2.min.js) in browser environment
      const sdkModule = (await import('scanbot-web-sdk/ui')) as unknown as { default: typeof ScanbotSDKType };
      const ScanbotSDK = sdkModule.default;

      const instance = await ScanbotSDK.initialize({
        licenseKey: process.env.NEXT_PUBLIC_SCANBOT_LICENSE_KEY || '',
        enginePath: '/scanbot-web-sdk/bin/complete/',
        allowThreads: true,
      });

      scanbotInstance = instance;
      return instance;
    })();
  }

  return initPromise;
}

/**
 * Converts a Scanbot SBPage to a full-resolution Base64 JPEG data URL.
 */
export async function pageToDataUrl(page: SBPage, sdk: ScanbotSDKType): Promise<string> {
  try {
    const rawImage = await page.finalRawImage();
    const jpegBytes = await sdk.imageToJpeg(rawImage);
    const dataUrl = await sdk.toDataUrl(jpegBytes.buffer as ArrayBuffer);
    return dataUrl;
  } catch {
    // Fallback: use finalImageUrl (Object URL) and read via FileReader
    const blobUrl = await page.finalImageUrl();
    const res = await fetch(blobUrl);
    const blob = await res.blob();
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
}

export interface ScanIdOptions {
  title?: string;
  guidanceText?: string;
  mode: 'front' | 'back' | 'both';
}

export interface ScanIdResult {
  front?: string;
  back?: string;
}

/**
 * Launches the Scanbot Ready-to-Use UI Document Scanner tuned specifically for ID cards:
 * - Live camera preview with real-time edge contour detection
 * - Standard ID-1 card aspect ratio viewfinder (85.6mm x 53.98mm)
 * - Auto-capture on stability & proper placement
 * - Automatic perspective / keystone correction and straightening
 * - Enhanced color document filtering (paper whitening, contrast enhancement)
 * - Automatic blur / quality analyzer rejection & retake prompts
 * - Full resolution preserved (documentImageSizeLimit = 0)
 */
export async function launchScanbotIdScanner(
  options: ScanIdOptions
): Promise<ScanIdResult | null> {
  const sdk = await getScanbotSDK();
  if (!sdk) {
    throw new Error('Scanbot SDK failed to initialize or is running in non-browser context');
  }

  const sdkModule = (await import('scanbot-web-sdk/ui')) as unknown as { default: typeof ScanbotSDKType };
  const ScanbotSDK = sdkModule.default;
  const ScanbotSDKUI = ScanbotSDK.UI;
  const Config = ScanbotSDKUI.Config;

  const flowConfig = new Config.DocumentScanningFlow();

  // 1. Output settings
  flowConfig.outputSettings.pagesScanLimit = options.mode === 'both' ? 2 : 1;
  flowConfig.outputSettings.documentImageSizeLimit = 0; // 0 = preserve full uncompressed resolution

  // Image enhancement filter: ColorDocumentFilter sharpens text, enhances contrast, and whitens background
  (flowConfig.outputSettings as any).defaultFilter = {
    _type: 'ColorDocumentFilter',
    contrastEnhancement: 0.6,
    colorEnhancement: 0.4,
    paperWhitening: 1.0,
    paperWhiteningBias: 5.0,
  };

  // 2. Camera screen & viewfinder
  const camera = flowConfig.screens.camera;

  // Viewfinder matching standard ID-1 card (85.6mm x 53.98mm ~ 1.586)
  camera.viewFinder.visible = true;
  (camera.viewFinder as any).aspectRatio = {
    width: 85.6,
    height: 53.98,
  };

  // Real-time document edge detection polygon
  camera.polygon.visibility = 'ENABLED';

  // Camera behavior & auto-capture sensitivity
  camera.cameraConfiguration.autoSnappingEnabled = true;
  camera.cameraConfiguration.autoSnappingSensitivity = 0.85;
  camera.cameraConfiguration.autoCropOnManualSnap = true;

  // Document contour detection parameters tuned for ID cards
  camera.scannerParameters.aspectRatios = [{ width: 85.6, height: 53.98 } as any];
  camera.scannerParameters.acceptedAspectRatioScore = 80;

  // Document Quality Analyzer: reject blurry / poor scans & prompt for retake
  camera.acknowledgement.acknowledgementMode = 'UNACCEPTABLE_QUALITY';

  // Titles & Guidance
  let defaultTitle = 'Scan ID Document';
  let defaultGuidance = 'Align your ID inside the frame';
  if (options.mode === 'front') {
    defaultTitle = 'Scan Front of ID';
    defaultGuidance = 'Hold still and align the FRONT of the ID inside the frame';
  } else if (options.mode === 'back') {
    defaultTitle = 'Scan Back of ID';
    defaultGuidance = 'Hold still and align the BACK of the ID inside the frame';
  } else if (options.mode === 'both') {
    defaultTitle = 'Scan ID Card (Front, then Back)';
    defaultGuidance = 'Scan front first; then flip and scan back';
  }

  camera.topBarTitle.text = options.title || defaultTitle;
  camera.topUserGuidance.title.text = options.guidanceText || defaultGuidance;

  // If scanning a single page, return immediately after quality acceptance without extra review step
  if (options.mode !== 'both') {
    flowConfig.screens.review.enabled = false;
  } else {
    flowConfig.screens.review.enabled = true;
  }

  // Launch RTU UI Document Scanner
  const result = await ScanbotSDKUI.createDocumentScanner(flowConfig);
  if (!result || !result.document || result.document.pages.length === 0) {
    return null;
  }

  const pages = result.document.pages;
  if (options.mode === 'front') {
    const front = await pageToDataUrl(pages[0], sdk);
    return { front };
  } else if (options.mode === 'back') {
    const back = await pageToDataUrl(pages[0], sdk);
    return { back };
  } else {
    // both
    const front = await pageToDataUrl(pages[0], sdk);
    const back = pages.length > 1 ? await pageToDataUrl(pages[1], sdk) : undefined;
    return { front, back };
  }
}
