/**
 * In-House High-Performance Document Scanner Launcher
 * 100% Free & Open-Source — No Paid Commercial Licenses, No Domain Restrictions.
 * Drop-in replacement for previous proprietary Scanbot integration.
 */

import React from 'react';
import { createRoot } from 'react-dom/client';
import { IdDocumentScannerModal } from '@/components/scanner/id-document-scanner-modal';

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
 * Launches the high-resolution ID Document Scanner:
 * - Real-time camera viewfinder calibrated for standard ID-1 card dimensions (85.6mm x 53.98mm)
 * - Live corner & edge contour detection polygon
 * - Auto-capture on stability & placement with manual snap fallback
 * - 4-Point projective homography perspective dewarping & straightening
 * - Document scan enhancement (paper whitening, adaptive contrast, text sharpening)
 * - Preserves full uncompressed resolution
 * - 100% client-side & free forever
 */
export async function launchScanbotIdScanner(
  options: ScanIdOptions
): Promise<ScanIdResult | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  return new Promise<ScanIdResult | null>((resolve) => {
    const container = document.createElement('div');
    container.id = 'id-document-scanner-root';
    document.body.appendChild(container);

    const root = createRoot(container);

    const cleanup = () => {
      try {
        root.unmount();
      } catch (e) {
        console.warn('Failed to unmount scanner modal:', e);
      }
      container.remove();
    };

    const handleComplete = (result: ScanIdResult) => {
      cleanup();
      resolve(result);
    };

    const handleCancel = () => {
      cleanup();
      resolve(null);
    };

    root.render(
      React.createElement(IdDocumentScannerModal, {
        mode: options.mode,
        title: options.title,
        guidanceText: options.guidanceText,
        onComplete: handleComplete,
        onCancel: handleCancel,
      })
    );
  });
}

// Alias for semantic clarity
export const launchIdDocumentScanner = launchScanbotIdScanner;

/**
 * Compatibility helper returning mock instance for legacy callers
 */
export async function getScanbotSDK(): Promise<any> {
  return {
    isAvailable: true,
  };
}
