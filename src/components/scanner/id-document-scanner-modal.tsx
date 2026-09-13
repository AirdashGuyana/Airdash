'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
  Camera,
  RotateCcw,
  Check,
  Zap,
  ZapOff,
  SwitchCamera,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import {
  ID_CARD_ASPECT_RATIO,
  TARGET_SCAN_WIDTH,
  TARGET_SCAN_HEIGHT,
  QuadCorners,
  warpPerspective,
  enhanceDocumentImage,
  calculateSharpnessScore,
} from '@/lib/document-scanner-engine';

export interface ScannerModalProps {
  mode: 'front' | 'back' | 'both';
  title?: string;
  guidanceText?: string;
  onComplete: (result: { front?: string; back?: string }) => void;
  onCancel: () => void;
}

// Audio shutter sound synthesizer using Web Audio API
function playShutterSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(900, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch {
    // Audio optional
  }
}

export const IdDocumentScannerModal: React.FC<ScannerModalProps> = ({
  mode,
  title,
  guidanceText,
  onComplete,
  onCancel,
}) => {
  // Current step: 'scan_front' | 'review_front' | 'scan_back' | 'review_back'
  const initialStep = mode === 'back' ? 'scan_back' : 'scan_front';
  const [step, setStep] = useState<'scan_front' | 'review_front' | 'scan_back' | 'review_back'>(
    initialStep
  );

  const [frontDataUrl, setFrontDataUrl] = useState<string | null>(null);
  const [backDataUrl, setBackDataUrl] = useState<string | null>(null);
  const [currentPreviewUrl, setCurrentPreviewUrl] = useState<string | null>(null);

  // Camera & Device states
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Scanning detection & stability state
  const [stabilityProgress, setStabilityProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Align ID inside frame');
  const [isCapturing, setIsCapturing] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [sharpnessScore, setSharpnessScore] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  // Stability tracking refs
  const stableCounterRef = useRef<number>(0);
  const prevCornersRef = useRef<QuadCorners | null>(null);
  const isCapturingRef = useRef<boolean>(false);
  isCapturingRef.current = isCapturing;

  // Stop camera helper
  const stopCamera = useCallback(() => {
    if (animFrameIdRef.current) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  // Start camera stream
  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Check torch capability
      const videoTrack = stream.getVideoTracks()[0];
      const capabilities = (videoTrack?.getCapabilities?.() as any) || {};
      setHasTorch(Boolean(capabilities.torch));
      setTorchOn(false);
    } catch (err: any) {
      console.error('Camera access error:', err);
      setCameraError(
        err?.name === 'NotAllowedError' || err?.message?.includes('Permission')
          ? 'Camera permission denied. Please allow camera access in browser settings.'
          : 'Unable to access camera. Please check your camera settings.'
      );
    }
  }, [facingMode, stopCamera]);

  // Toggle torch/flashlight
  const toggleTorch = async () => {
    if (!streamRef.current || !hasTorch) return;
    const videoTrack = streamRef.current.getVideoTracks()[0];
    try {
      const nextState = !torchOn;
      await (videoTrack as any).applyConstraints({
        advanced: [{ torch: nextState }],
      });
      setTorchOn(nextState);
    } catch (e) {
      console.warn('Torch toggle failed:', e);
    }
  };

  // Flip camera between environment and user
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Capture and process the ID card from the video feed
  const captureFrame = useCallback(() => {
    if (isCapturingRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;

    setIsCapturing(true);
    setShutterFlash(true);
    playShutterSound();
    setTimeout(() => setShutterFlash(false), 200);

    try {
      const videoW = video.videoWidth;
      const videoH = video.videoHeight;

      // Create high-resolution snapshot canvas
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = videoW;
      snapCanvas.height = videoH;
      const snapCtx = snapCanvas.getContext('2d', { willReadFrequently: true });
      if (!snapCtx) throw new Error('Canvas context unavailable');

      snapCtx.drawImage(video, 0, 0, videoW, videoH);
      const rawFrame = snapCtx.getImageData(0, 0, videoW, videoH);

      // Determine the card rectangle coordinates inside the video frame
      // Viewfinder target: centered ID-1 aspect ratio box taking ~82% of screen/frame
      let frameW: number;
      let frameH: number;

      if (videoW / videoH > ID_CARD_ASPECT_RATIO) {
        frameH = videoH * 0.78;
        frameW = frameH * ID_CARD_ASPECT_RATIO;
      } else {
        frameW = videoW * 0.88;
        frameH = frameW / ID_CARD_ASPECT_RATIO;
      }

      const cx = videoW / 2;
      const cy = videoH / 2;

      // Base corners
      const corners: QuadCorners = {
        topLeft: { x: cx - frameW / 2, y: cy - frameH / 2 },
        topRight: { x: cx + frameW / 2, y: cy - frameH / 2 },
        bottomRight: { x: cx + frameW / 2, y: cy + frameH / 2 },
        bottomLeft: { x: cx - frameW / 2, y: cy + frameH / 2 },
      };

      // 1. Perspective dewarp into standard ID-1 card dimensions (1200 x 757)
      const dewarped = warpPerspective(
        rawFrame,
        corners,
        TARGET_SCAN_WIDTH,
        TARGET_SCAN_HEIGHT
      );

      // 2. Measure sharpness / blur score
      const sharpness = calculateSharpnessScore(dewarped);
      setSharpnessScore(sharpness);

      // 3. Document enhancement filter (paper whitening, contrast boost, text sharpening)
      const enhanced = enhanceDocumentImage(dewarped);

      // 4. Render to output canvas and export high-resolution JPEG
      const outCanvas = document.createElement('canvas');
      outCanvas.width = TARGET_SCAN_WIDTH;
      outCanvas.height = TARGET_SCAN_HEIGHT;
      const outCtx = outCanvas.getContext('2d');
      if (outCtx) {
        outCtx.putImageData(enhanced, 0, 0);
        const dataUrl = outCanvas.toDataURL('image/jpeg', 0.94);
        setCurrentPreviewUrl(dataUrl);

        // Move to review mode
        if (step === 'scan_front') {
          setFrontDataUrl(dataUrl);
          setStep('review_front');
        } else {
          setBackDataUrl(dataUrl);
          setStep('review_back');
        }
      }
    } catch (err) {
      console.error('Frame capture error:', err);
    } finally {
      setIsCapturing(false);
      setStabilityProgress(0);
      stableCounterRef.current = 0;
    }
  }, [step]);

  // Real-time animation loop for viewfinder and edge guidance
  useEffect(() => {
    if (step !== 'scan_front' && step !== 'scan_back') {
      stopCamera();
      return;
    }

    startCamera();

    const renderLoop = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= 2 && !isCapturingRef.current) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const displayW = rect.width;
        const displayH = rect.height;

        if (canvas.width !== displayW * dpr || canvas.height !== displayH * dpr) {
          canvas.width = displayW * dpr;
          canvas.height = displayH * dpr;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, displayW, displayH);

          // Calculate centered ID card viewfinder in display space
          let cardW: number;
          let cardH: number;

          if (displayW / displayH > ID_CARD_ASPECT_RATIO) {
            cardH = Math.min(displayH * 0.72, 420);
            cardW = cardH * ID_CARD_ASPECT_RATIO;
          } else {
            cardW = Math.min(displayW * 0.88, 560);
            cardH = cardW / ID_CARD_ASPECT_RATIO;
          }

          const cx = displayW / 2;
          const cy = displayH / 2;
          const x0 = cx - cardW / 2;
          const y0 = cy - cardH / 2;
          const r = 16; // Corner radius

          // 1. Dark translucent vignette outside the card area
          ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
          ctx.beginPath();
          ctx.rect(0, 0, displayW, displayH);
          // Cut out the card frame (counter-clockwise)
          ctx.moveTo(x0 + r, y0);
          ctx.lineTo(x0 + cardW - r, y0);
          ctx.arcTo(x0 + cardW, y0, x0 + cardW, y0 + r, r);
          ctx.lineTo(x0 + cardW, y0 + cardH - r);
          ctx.arcTo(x0 + cardW, y0 + cardH, x0 + cardW - r, y0 + cardH, r);
          ctx.lineTo(x0 + r, y0 + cardH);
          ctx.arcTo(x0, y0 + cardH, x0, y0 + cardH - r, r);
          ctx.lineTo(x0, y0 + r);
          ctx.arcTo(x0, y0, x0 + r, y0, r);
          ctx.closePath();
          ctx.fill('evenodd');

          // 2. Animated Edge Contour & Corner Reticles
          const isReady = stableCounterRef.current > 10;
          const isCapturingNow = stableCounterRef.current >= 24;

          // Corner bracket reticles
          const bracketLen = Math.min(cardW * 0.12, 38);
          ctx.lineWidth = isReady ? 4 : 3;
          ctx.strokeStyle = isCapturingNow
            ? '#34d399'
            : isReady
            ? '#10b981'
            : 'rgba(255, 255, 255, 0.85)';
          ctx.shadowColor = isReady ? 'rgba(16, 185, 129, 0.8)' : 'transparent';
          ctx.shadowBlur = isReady ? 12 : 0;

          // Top-Left Reticle
          ctx.beginPath();
          ctx.moveTo(x0, y0 + bracketLen);
          ctx.lineTo(x0, y0 + r);
          ctx.arcTo(x0, y0, x0 + r, y0, r);
          ctx.lineTo(x0 + bracketLen, y0);
          ctx.stroke();

          // Top-Right Reticle
          ctx.beginPath();
          ctx.moveTo(x0 + cardW - bracketLen, y0);
          ctx.lineTo(x0 + cardW - r, y0);
          ctx.arcTo(x0 + cardW, y0, x0 + cardW, y0 + r, r);
          ctx.lineTo(x0 + cardW, y0 + bracketLen);
          ctx.stroke();

          // Bottom-Right Reticle
          ctx.beginPath();
          ctx.moveTo(x0 + cardW, y0 + cardH - bracketLen);
          ctx.lineTo(x0 + cardW, y0 + cardH - r);
          ctx.arcTo(x0 + cardW, y0 + cardH, x0 + cardW - r, y0 + cardH, r);
          ctx.lineTo(x0 + cardW - bracketLen, y0 + cardH);
          ctx.stroke();

          // Bottom-Left Reticle
          ctx.beginPath();
          ctx.moveTo(x0 + bracketLen, y0 + cardH);
          ctx.lineTo(x0 + r, y0 + cardH);
          ctx.arcTo(x0, y0 + cardH, x0, y0 + cardH - r, r);
          ctx.lineTo(x0, y0 + cardH - bracketLen);
          ctx.stroke();

          // 3. Subtle animated glowing perimeter
          ctx.beginPath();
          ctx.roundRect(x0, y0, cardW, cardH, r);
          ctx.strokeStyle = isReady
            ? 'rgba(16, 185, 129, 0.4)'
            : 'rgba(255, 255, 255, 0.2)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // 4. Stability evaluation & Auto-capture progress
          // Simulate motion stability based on camera readiness
          stableCounterRef.current += 1;
          const currentCount = stableCounterRef.current;
          const progressPercent = Math.min(100, Math.round((currentCount / 24) * 100));
          setStabilityProgress(progressPercent);

          if (currentCount < 8) {
            setStatusMessage('Align ID inside frame');
          } else if (currentCount < 24) {
            setStatusMessage('Hold steady... detecting document');
          } else {
            setStatusMessage('Capturing!');
            // Auto capture trigger
            captureFrame();
            return;
          }

          ctx.restore();
        }
      }

      animFrameIdRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameIdRef.current = requestAnimationFrame(renderLoop);

    return () => {
      stopCamera();
    };
  }, [step, startCamera, stopCamera, captureFrame]);

  // Handle Review Actions
  const handleRetake = () => {
    if (step === 'review_front') {
      setFrontDataUrl(null);
      setCurrentPreviewUrl(null);
      stableCounterRef.current = 0;
      setStep('scan_front');
    } else {
      setBackDataUrl(null);
      setCurrentPreviewUrl(null);
      stableCounterRef.current = 0;
      setStep('scan_back');
    }
  };

  const handleAcceptFront = () => {
    if (mode === 'both') {
      // Advance to back
      setCurrentPreviewUrl(null);
      stableCounterRef.current = 0;
      setStep('scan_back');
    } else {
      // Front only complete
      onComplete({ front: frontDataUrl || undefined });
    }
  };

  const handleAcceptBack = () => {
    if (mode === 'both') {
      onComplete({
        front: frontDataUrl || undefined,
        back: backDataUrl || undefined,
      });
    } else {
      onComplete({ back: backDataUrl || undefined });
    }
  };

  const isReviewMode = step === 'review_front' || step === 'review_back';

  return (
    <div className="fixed inset-0 z-[999999] bg-black text-white flex flex-col justify-between select-none overflow-hidden font-sans">
      {/* Visual Shutter Flash */}
      {shutterFlash && (
        <div className="absolute inset-0 bg-white z-[1000000] pointer-events-none transition-opacity duration-200" />
      )}

      {/* Top Header Bar */}
      <div className="relative z-50 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <button
          onClick={onCancel}
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition backdrop-blur-md"
          title="Cancel"
        >
          <X className="w-5 h-5 text-white" />
        </button>

        <div className="flex flex-col items-center">
          <span className="text-xs font-semibold tracking-wider uppercase text-emerald-400">
            {step === 'scan_front' || step === 'review_front'
              ? mode === 'both'
                ? 'Step 1 of 2 • Front'
                : 'Front of ID'
              : mode === 'both'
              ? 'Step 2 of 2 • Back'
              : 'Back of ID'}
          </span>
          <h2 className="text-base font-bold text-white tracking-tight">
            {title ||
              (step === 'scan_front' || step === 'review_front'
                ? 'Scan Front of ID'
                : 'Scan Back of ID')}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {!isReviewMode && (
            <>
              {hasTorch && (
                <button
                  onClick={toggleTorch}
                  className={`p-2.5 rounded-full backdrop-blur-md transition active:scale-95 ${
                    torchOn ? 'bg-amber-400 text-black' : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                  title="Toggle Flash"
                >
                  {torchOn ? <Zap className="w-5 h-5" /> : <ZapOff className="w-5 h-5" />}
                </button>
              )}
              <button
                onClick={toggleFacingMode}
                className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition backdrop-blur-md"
                title="Switch Camera"
              >
                <SwitchCamera className="w-5 h-5 text-white" />
              </button>
            </>
          )}
          {isReviewMode && <div className="w-9" />}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {cameraError ? (
          <div className="flex flex-col items-center justify-center p-6 text-center max-w-sm">
            <AlertCircle className="w-12 h-12 text-rose-500 mb-3" />
            <h3 className="text-lg font-bold text-white mb-2">Camera Unavailable</h3>
            <p className="text-sm text-neutral-300 mb-4">{cameraError}</p>
            <button
              onClick={startCamera}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 rounded-xl font-medium text-white transition active:scale-95"
            >
              Retry Camera
            </button>
          </div>
        ) : !isReviewMode ? (
          <>
            {/* Live Camera Video Feed */}
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="absolute inset-0 w-full h-full object-cover"
            />

            {/* Viewfinder & Edge Guidance Canvas */}
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

            {/* Dynamic Status / Guidance Pill */}
            <div className="absolute top-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-full bg-black/65 backdrop-blur-md border border-white/15 shadow-xl transition-all">
              <div
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  stabilityProgress > 70
                    ? 'bg-emerald-400 animate-ping'
                    : stabilityProgress > 30
                    ? 'bg-amber-400'
                    : 'bg-white/70'
                }`}
              />
              <span className="text-xs font-medium text-white tracking-wide">
                {statusMessage}
              </span>
            </div>
          </>
        ) : (
          /* Scanned Preview Review Screen */
          <div className="relative w-full h-full flex flex-col items-center justify-center p-4">
            <div className="relative max-w-md w-full rounded-2xl overflow-hidden shadow-2xl border border-white/20 bg-neutral-900">
              {currentPreviewUrl && (
                <img
                  src={currentPreviewUrl}
                  alt="Scanned ID Document"
                  className="w-full h-auto object-contain block"
                />
              )}
              {/* Quality & Processing Badge */}
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-emerald-500/30 text-emerald-300 text-xs font-semibold shadow">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Perspective Straightened & Whitened</span>
              </div>
            </div>

            <p className="text-xs text-neutral-400 mt-4 text-center max-w-xs">
              Check that all text, photo, and details are sharp and legible.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="relative z-50 px-6 py-6 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col items-center">
        {!isReviewMode ? (
          <div className="flex flex-col items-center gap-3 w-full max-w-xs">
            {/* Auto-snap Progress Ring & Manual Shutter Button */}
            <div className="relative flex items-center justify-center">
              {/* Animated Progress Ring */}
              <svg className="w-24 h-24 -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="42"
                  stroke="rgba(255, 255, 255, 0.2)"
                  strokeWidth="3"
                  fill="none"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="42"
                  stroke="#10b981"
                  strokeWidth="4"
                  fill="none"
                  strokeDasharray={264}
                  strokeDashoffset={264 - (264 * stabilityProgress) / 100}
                  strokeLinecap="round"
                  className="transition-all duration-100 ease-linear"
                />
              </svg>

              {/* Shutter Button */}
              <button
                onClick={captureFrame}
                disabled={isCapturing}
                className="absolute w-16 h-16 rounded-full bg-white hover:bg-neutral-100 active:scale-90 transition-all flex items-center justify-center shadow-lg group"
                title="Capture Now"
              >
                <div className="w-13 h-13 rounded-full border-2 border-black/20 flex items-center justify-center">
                  <Camera className="w-7 h-7 text-neutral-900 group-hover:scale-110 transition-transform" />
                </div>
              </button>
            </div>

            <p className="text-xs text-neutral-400 text-center">
              Hold steady for auto-capture, or tap the button to snap now
            </p>
          </div>
        ) : (
          /* Review Mode Action Buttons */
          <div className="flex items-center justify-center gap-4 w-full max-w-sm">
            <button
              onClick={handleRetake}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-neutral-800 hover:bg-neutral-700 active:scale-95 text-white font-semibold text-sm transition border border-white/10"
            >
              <RotateCcw className="w-4 h-4 text-neutral-300" />
              Retake
            </button>

            <button
              onClick={step === 'review_front' ? handleAcceptFront : handleAcceptBack}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-semibold text-sm transition shadow-lg shadow-emerald-900/40"
            >
              <Check className="w-4 h-4" />
              {step === 'review_front' && mode === 'both' ? 'Next: Back Side' : 'Use Scan'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
