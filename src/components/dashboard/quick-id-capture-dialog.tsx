'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Customer } from '@/lib/types';
import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, doc, updateDoc } from 'firebase/firestore';
import {
  Loader2,
  Camera,
  RefreshCcw,
  Check,
  Sparkles,
  ShieldCheck,
  UserCheck,
  Zap,
  ZapOff,
  SwitchCamera,
  RotateCcw,
  Search,
  ArrowRight,
  UserPlus,
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  Layers,
  Phone,
  CreditCard,
  User as UserIcon,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { cn } from '@/lib/utils';
import {
  ID_CARD_ASPECT_RATIO,
  TARGET_SCAN_WIDTH,
  TARGET_SCAN_HEIGHT,
  QuadCorners,
  warpPerspective,
  enhanceDocumentImage,
  calculateSharpnessScore,
} from '@/lib/document-scanner-engine';

export type ScannerStep =
  | 'capture_front'
  | 'confirm_front'
  | 'capture_back'
  | 'confirm_back'
  | 'assign_customer'
  | 'select_customer_first';

interface QuickIdCaptureDialogProps {
  children: React.ReactNode;
}

// Shutter sound generator via Web Audio API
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

export function QuickIdCaptureDialog({ children }: QuickIdCaptureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<ScannerStep>('capture_front');
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Camera & Device states
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [stabilityProgress, setStabilityProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Align front of ID in frame');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const stableCounterRef = useRef<number>(0);
  const isCapturingRef = useRef<boolean>(false);
  isCapturingRef.current = isCapturing;
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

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
    if (videoRef.current) {
      videoRef.current.srcObject = null;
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
          ? 'Camera permission denied. Please allow camera access in your browser settings.'
          : 'Unable to access camera. Please check your device camera settings.'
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

  // Switch between front/back camera
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Reset all state on open/close
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setStep('capture_front');
      setFrontImage(null);
      setBackImage(null);
      setSelectedCustomer(null);
      setSearchTerm('');
      setIsProcessing(false);
      setCameraError(null);
      setStabilityProgress(0);
      stableCounterRef.current = 0;
    }
  }, [isOpen, stopCamera]);

  // Handle active camera lifecycle when switching steps
  const isCameraActive = isOpen && (step === 'capture_front' || step === 'capture_back');

  useEffect(() => {
    if (isCameraActive) {
      startCamera();
    } else {
      stopCamera();
    }
  }, [isCameraActive, facingMode, startCamera, stopCamera]);

  // Auto-focus search input when reaching assign_customer step
  useEffect(() => {
    if (step === 'assign_customer' || step === 'select_customer_first') {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [step]);

  // High-performance perspective dewarping & document enhancement capture
  const captureFrame = useCallback(() => {
    if (isCapturingRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;

    setIsCapturing(true);
    setShutterFlash(true);
    playShutterSound();
    setTimeout(() => setShutterFlash(false), 180);

    try {
      const videoW = video.videoWidth;
      const videoH = video.videoHeight;
      if (!videoW || !videoH) throw new Error('Video dimensions unavailable');

      // Create snapshot canvas
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = videoW;
      snapCanvas.height = videoH;
      const snapCtx = snapCanvas.getContext('2d', { willReadFrequently: true });
      if (!snapCtx) throw new Error('Canvas context unavailable');

      snapCtx.drawImage(video, 0, 0, videoW, videoH);
      const rawFrame = snapCtx.getImageData(0, 0, videoW, videoH);

      // Centered ID-1 card bounding box (aspect ratio ~1.5858)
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

      const corners: QuadCorners = {
        topLeft: { x: cx - frameW / 2, y: cy - frameH / 2 },
        topRight: { x: cx + frameW / 2, y: cy - frameH / 2 },
        bottomRight: { x: cx + frameW / 2, y: cy + frameH / 2 },
        bottomLeft: { x: cx - frameW / 2, y: cy + frameH / 2 },
      };

      // 1. Perspective dewarp into standard 1200x757 card
      const dewarped = warpPerspective(rawFrame, corners, TARGET_SCAN_WIDTH, TARGET_SCAN_HEIGHT);

      // 2. Document enhancement (paper whitening, contrast boost, text sharpening)
      const enhanced = enhanceDocumentImage(dewarped);

      // 3. Render high-resolution scan
      const outCanvas = document.createElement('canvas');
      outCanvas.width = TARGET_SCAN_WIDTH;
      outCanvas.height = TARGET_SCAN_HEIGHT;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) throw new Error('Output canvas error');

      outCtx.putImageData(enhanced, 0, 0);
      const dataUrl = outCanvas.toDataURL('image/jpeg', 0.94);

      if (step === 'capture_front') {
        setFrontImage(dataUrl);
        setStep('confirm_front');
      } else if (step === 'capture_back') {
        setBackImage(dataUrl);
        setStep('confirm_back');
      }
    } catch (err) {
      console.error('Frame capture error:', err);
      toast({
        variant: 'destructive',
        title: 'Capture Failed',
        description: 'Could not capture document image. Please try again.',
      });
    } finally {
      setIsCapturing(false);
      setStabilityProgress(0);
      stableCounterRef.current = 0;
    }
  }, [step, toast]);

  // Real-time viewfinder render loop with edge brackets and auto-capture detection
  useEffect(() => {
    if (step !== 'capture_front' && step !== 'capture_back') {
      return;
    }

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

          // Card dimensions in viewport display space
          let cardW: number;
          let cardH: number;

          if (displayW / displayH > ID_CARD_ASPECT_RATIO) {
            cardH = Math.min(displayH * 0.72, 380);
            cardW = cardH * ID_CARD_ASPECT_RATIO;
          } else {
            cardW = Math.min(displayW * 0.88, 520);
            cardH = cardW / ID_CARD_ASPECT_RATIO;
          }

          const cx = displayW / 2;
          const cy = displayH / 2;
          const x0 = cx - cardW / 2;
          const y0 = cy - cardH / 2;
          const r = 14;

          // 1. Dark vignette outside the card area
          ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
          ctx.beginPath();
          ctx.rect(0, 0, displayW, displayH);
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

          // 2. Corner bracket reticles
          const isReady = stableCounterRef.current > 8;
          const isCapturingNow = stableCounterRef.current >= 24;
          const bracketLen = Math.min(cardW * 0.12, 34);

          ctx.lineWidth = isReady ? 4 : 3;
          ctx.strokeStyle = isCapturingNow
            ? '#34d399'
            : isReady
            ? '#10b981'
            : 'rgba(255, 255, 255, 0.9)';
          ctx.shadowColor = isReady ? 'rgba(16, 185, 129, 0.7)' : 'transparent';
          ctx.shadowBlur = isReady ? 10 : 0;

          // Top-Left
          ctx.beginPath();
          ctx.moveTo(x0, y0 + bracketLen);
          ctx.lineTo(x0, y0 + r);
          ctx.arcTo(x0, y0, x0 + r, y0, r);
          ctx.lineTo(x0 + bracketLen, y0);
          ctx.stroke();

          // Top-Right
          ctx.beginPath();
          ctx.moveTo(x0 + cardW - bracketLen, y0);
          ctx.lineTo(x0 + cardW - r, y0);
          ctx.arcTo(x0 + cardW, y0, x0 + cardW, y0 + r, r);
          ctx.lineTo(x0 + cardW, y0 + bracketLen);
          ctx.stroke();

          // Bottom-Right
          ctx.beginPath();
          ctx.moveTo(x0 + cardW, y0 + cardH - bracketLen);
          ctx.lineTo(x0 + cardW, y0 + cardH - r);
          ctx.arcTo(x0 + cardW, y0 + cardH, x0 + cardW - r, y0 + cardH, r);
          ctx.lineTo(x0 + cardW - bracketLen, y0 + cardH);
          ctx.stroke();

          // Bottom-Left
          ctx.beginPath();
          ctx.moveTo(x0 + bracketLen, y0 + cardH);
          ctx.lineTo(x0 + r, y0 + cardH);
          ctx.arcTo(x0, y0 + cardH, x0, y0 + cardH - r, r);
          ctx.lineTo(x0, y0 + cardH - bracketLen);
          ctx.stroke();

          // 3. Subtle perimeter outline
          ctx.beginPath();
          ctx.roundRect(x0, y0, cardW, cardH, r);
          ctx.strokeStyle = isReady ? 'rgba(16, 185, 129, 0.35)' : 'rgba(255, 255, 255, 0.2)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // 4. Stability evaluation & Auto-capture progress
          stableCounterRef.current += 1;
          const currentCount = stableCounterRef.current;
          const progressPercent = Math.min(100, Math.round((currentCount / 24) * 100));
          setStabilityProgress(progressPercent);

          const sideText = step === 'capture_front' ? 'front of ID' : 'back of ID';
          if (currentCount < 8) {
            setStatusMessage(`Align ${sideText} inside frame`);
          } else if (currentCount < 24) {
            setStatusMessage('Hold steady... detecting document');
          } else {
            setStatusMessage('Capturing!');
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
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
    };
  }, [step, captureFrame]);

  // Customer search & collection
  const customersQuery = useMemoFirebase(
    () => (firestore ? collection(firestore, 'customers') : null),
    [firestore]
  );
  const { data: allCustomers, isLoading: areCustomersLoading } =
    useCollection<Customer>(customersQuery);

  const filteredCustomers = useMemo(() => {
    if (!allCustomers) return [];
    if (!searchTerm.trim()) return allCustomers;
    const term = searchTerm.toLowerCase().trim();
    return allCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        (c.idNumber && c.idNumber.toLowerCase().includes(term)) ||
        (c.phoneNumber && c.phoneNumber.toLowerCase().includes(term))
    );
  }, [allCustomers, searchTerm]);

  // Retake handlers
  const handleRetakeFront = () => {
    setFrontImage(null);
    stableCounterRef.current = 0;
    setStep('capture_front');
  };

  const handleRetakeBack = () => {
    setBackImage(null);
    stableCounterRef.current = 0;
    setStep('capture_back');
  };

  // Advance to back scan
  const handleConfirmFront = () => {
    stableCounterRef.current = 0;
    setStep('capture_back');
  };

  // Advance to customer assignment (AUTOMATIC & SEAMLESS)
  const handleConfirmBack = () => {
    if (selectedCustomer) {
      // If customer was already chosen via 'Select Customer First' mode, trigger save directly
      handleSave();
    } else {
      // Smoothly advance to customer assignment step
      setStep('assign_customer');
    }
  };

  // Upload and save ID images to selected customer
  const handleSave = async () => {
    if (!firestore || !user || !selectedCustomer || !frontImage || !backImage) {
      toast({
        variant: 'destructive',
        title: 'Missing Details',
        description: 'Please capture both ID sides and select a customer.',
      });
      return;
    }

    setIsProcessing(true);

    const uploadImage = async (dataUrl: string, side: 'front' | 'back') => {
      const arrayBuffer = await (await fetch(dataUrl)).arrayBuffer();
      const blob = new Blob([arrayBuffer], { type: 'image/jpeg' });
      const formData = new FormData();
      formData.append('file', blob, `id-${side}-${selectedCustomer.id}.jpg`);

      const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
      if (!response.ok) {
        throw new Error(`Failed to upload ${side} of ID image.`);
      }
      const { publicUrl } = await response.json();
      return publicUrl;
    };

    try {
      const [frontUrl, backUrl] = await Promise.all([
        uploadImage(frontImage, 'front'),
        uploadImage(backImage, 'back'),
      ]);

      const customerRef = doc(firestore, 'customers', selectedCustomer.id);
      await updateDoc(customerRef, {
        idImageUrlFront: frontUrl,
        idImageUrlBack: backUrl,
      });

      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Customer',
        entityId: selectedCustomer.id,
        details: `Updated ID images for ${selectedCustomer.name} via Quick ID Scanner.`,
      });

      toast({
        title: 'ID Linked Successfully',
        description: `Front & back ID images saved to ${selectedCustomer.name}.`,
      });

      setIsOpen(false);
    } catch (error: any) {
      console.error('Save ID Error:', error);
      toast({
        variant: 'destructive',
        title: 'Failed to Save ID',
        description: error?.message || 'Could not upload and link ID images.',
      });
      setIsProcessing(false);
    }
  };

  // Header step progression titles
  const getHeaderInfo = () => {
    switch (step) {
      case 'capture_front':
        return {
          stepNum: '1 of 3',
          badge: 'Step 1 — Front of ID',
          title: 'Scan Front of ID Card',
          subtitle: 'Hold ID inside the guide frame for automatic perspective capture',
        };
      case 'confirm_front':
        return {
          stepNum: '1 of 3',
          badge: 'Review Front',
          title: 'Front Scanned & Straightened',
          subtitle: 'Verify sharpness, photo, and text legibility before flipping',
        };
      case 'capture_back':
        return {
          stepNum: '2 of 3',
          badge: 'Step 2 — Back of ID',
          title: 'Scan Back of ID Card',
          subtitle: 'Flip card over and hold steady inside the guide frame',
        };
      case 'confirm_back':
        return {
          stepNum: '2 of 3',
          badge: 'Review Back',
          title: 'Back Scanned & Straightened',
          subtitle: 'Verify barcode, signature, and details are clear',
        };
      case 'assign_customer':
        return {
          stepNum: '3 of 3',
          badge: 'Step 3 — Link Customer',
          title: 'Assign ID to Customer',
          subtitle: 'Search and select the customer profile to link these ID scans to',
        };
      case 'select_customer_first':
        return {
          stepNum: 'Step 1',
          badge: 'Select Customer First',
          title: 'Choose Customer Profile',
          subtitle: 'Select the customer first, then scan front and back of ID',
        };
    }
  };

  const headerInfo = getHeaderInfo();

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="max-w-2xl w-full p-0 overflow-hidden rounded-2xl border bg-background shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header with Step Indicator & Mode Toggle */}
        <DialogHeader className="px-6 pt-5 pb-4 border-b bg-muted/20 flex-shrink-0">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20 flex-shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    {headerInfo.badge}
                  </span>
                  <span className="text-xs text-muted-foreground">• {headerInfo.stepNum}</span>
                </div>
                <DialogTitle className="text-base font-bold tracking-tight text-foreground mt-0.5 truncate">
                  {headerInfo.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground truncate">
                  {headerInfo.subtitle}
                </DialogDescription>
              </div>
            </div>

            {/* Quick Flow Switcher */}
            {(step === 'capture_front' || step === 'select_customer_first') && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-[11px] h-7 px-2.5 flex-shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  if (step === 'capture_front') {
                    setStep('select_customer_first');
                  } else {
                    setStep('capture_front');
                  }
                }}
              >
                {step === 'capture_front' ? 'Select Customer First?' : 'Scan First?'}
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* Shutter Flash Animation */}
        {shutterFlash && (
          <div className="absolute inset-0 bg-white z-[9999] pointer-events-none transition-opacity duration-150" />
        )}

        {/* Main Body Area */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
          {/* CAMERA CAPTURE VIEW (FRONT OR BACK) */}
          {(step === 'capture_front' || step === 'capture_back') && (
            <div className="relative w-full aspect-[16/10] sm:aspect-[16/10] bg-black overflow-hidden flex items-center justify-center select-none">
              {cameraError ? (
                <div className="flex flex-col items-center justify-center p-6 text-center max-w-sm">
                  <AlertCircle className="w-10 h-10 text-rose-500 mb-2" />
                  <p className="text-sm font-semibold text-white mb-1">Camera Unavailable</p>
                  <p className="text-xs text-neutral-300 mb-4">{cameraError}</p>
                  <Button
                    size="sm"
                    onClick={startCamera}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                  >
                    Retry Camera
                  </Button>
                </div>
              ) : (
                <>
                  {/* Live Video Feed */}
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="absolute inset-0 w-full h-full object-cover"
                  />

                  {/* Viewfinder & Edge Reticle Canvas */}
                  <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  />

                  {/* Top Bar Controls (Torch + Camera Flip) */}
                  <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                    {hasTorch && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        className={cn(
                          'p-2 rounded-full backdrop-blur-md transition active:scale-95 text-xs',
                          torchOn
                            ? 'bg-amber-400 text-black shadow-lg shadow-amber-400/40'
                            : 'bg-black/50 hover:bg-black/70 text-white border border-white/20'
                        )}
                        title="Toggle Flashlight"
                      >
                        {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleFacingMode}
                      className="p-2 rounded-full bg-black/50 hover:bg-black/70 text-white border border-white/20 backdrop-blur-md transition active:scale-95"
                      title="Switch Camera"
                    >
                      <SwitchCamera className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Guidance Status Pill */}
                  <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/20 shadow-xl">
                    <div
                      className={cn(
                        'w-2 h-2 rounded-full transition-colors',
                        stabilityProgress > 70
                          ? 'bg-emerald-400 animate-ping'
                          : stabilityProgress > 30
                          ? 'bg-amber-400'
                          : 'bg-white/70'
                      )}
                    />
                    <span className="text-xs font-medium text-white tracking-wide">
                      {statusMessage}
                    </span>
                  </div>

                  {/* Bottom Auto/Manual Shutter Controls */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5">
                    <div className="relative flex items-center justify-center">
                      {/* Stability Progress Ring */}
                      <svg className="w-20 h-20 -rotate-90">
                        <circle
                          cx="40"
                          cy="40"
                          r="34"
                          stroke="rgba(255, 255, 255, 0.25)"
                          strokeWidth="3"
                          fill="none"
                        />
                        <circle
                          cx="40"
                          cy="40"
                          r="34"
                          stroke="#10b981"
                          strokeWidth="3.5"
                          fill="none"
                          strokeDasharray={213}
                          strokeDashoffset={213 - (213 * stabilityProgress) / 100}
                          strokeLinecap="round"
                          className="transition-all duration-75 ease-linear"
                        />
                      </svg>

                      {/* Manual Snap Button */}
                      <button
                        type="button"
                        onClick={captureFrame}
                        disabled={isCapturing}
                        className="absolute w-14 h-14 rounded-full bg-white hover:bg-neutral-100 active:scale-90 transition-all flex items-center justify-center shadow-lg group"
                        title="Capture Now"
                      >
                        <div className="w-11 h-11 rounded-full border-2 border-black/20 flex items-center justify-center">
                          <Camera className="w-6 h-6 text-neutral-900 group-hover:scale-110 transition-transform" />
                        </div>
                      </button>
                    </div>

                    <span className="text-[11px] text-white/80 font-medium bg-black/60 backdrop-blur-sm px-2.5 py-0.5 rounded-full">
                      Hold steady to auto-capture or tap to snap
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* CONFIRM SCANNED FRONT */}
          {step === 'confirm_front' && frontImage && (
            <div className="p-6 flex flex-col items-center justify-center space-y-4">
              <div className="relative max-w-md w-full aspect-[1.586] rounded-2xl overflow-hidden shadow-xl border-2 border-emerald-500/30 bg-black">
                <img
                  src={frontImage}
                  alt="Scanned Front of ID"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-emerald-500/30 text-emerald-300 text-xs font-semibold shadow">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Perspective Straightened & Whitened</span>
                </div>
                <div className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-full bg-black/70 text-[11px] text-white font-medium uppercase tracking-wider">
                  Front Side
                </div>
              </div>

              <p className="text-xs text-muted-foreground text-center max-w-sm">
                Check that all text, photo, and details are sharp and legible before scanning the
                back.
              </p>
            </div>
          )}

          {/* CONFIRM SCANNED BACK */}
          {step === 'confirm_back' && backImage && (
            <div className="p-6 flex flex-col items-center justify-center space-y-4">
              <div className="relative max-w-md w-full aspect-[1.586] rounded-2xl overflow-hidden shadow-xl border-2 border-emerald-500/30 bg-black">
                <img
                  src={backImage}
                  alt="Scanned Back of ID"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-emerald-500/30 text-emerald-300 text-xs font-semibold shadow">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Perspective Straightened & Whitened</span>
                </div>
                <div className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-full bg-black/70 text-[11px] text-white font-medium uppercase tracking-wider">
                  Back Side
                </div>
              </div>

              <p className="text-xs text-muted-foreground text-center max-w-sm">
                Both sides are ready! Click below to select the customer and link this ID.
              </p>
            </div>
          )}

          {/* STEP 3: ASSIGN TO CUSTOMER (INTUITIVE & CONTINUOUS) */}
          {(step === 'assign_customer' || step === 'select_customer_first') && (
            <div className="p-6 space-y-5">
              {/* Dual Thumbnail Previews if already scanned */}
              {(frontImage || backImage) && (
                <div className="grid grid-cols-2 gap-3">
                  {frontImage && (
                    <div className="relative aspect-[1.586] rounded-xl overflow-hidden border bg-muted/20 shadow-sm">
                      <img
                        src={frontImage}
                        alt="Front ID Scan"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 left-2 text-[10px] font-bold uppercase tracking-wider text-white bg-black/70 px-2 py-0.5 rounded-md">
                        Front
                      </span>
                    </div>
                  )}
                  {backImage && (
                    <div className="relative aspect-[1.586] rounded-xl overflow-hidden border bg-muted/20 shadow-sm">
                      <img
                        src={backImage}
                        alt="Back ID Scan"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 left-2 text-[10px] font-bold uppercase tracking-wider text-white bg-black/70 px-2 py-0.5 rounded-md">
                        Back
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Customer Search Bar */}
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  placeholder="Search by customer name, ID number, or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 h-11 text-sm rounded-xl"
                />
              </div>

              {/* Customer Results List */}
              <div className="border rounded-xl overflow-hidden bg-card">
                <div className="max-h-52 overflow-y-auto divide-y">
                  {areCustomersLoading ? (
                    <div className="flex items-center justify-center p-8 text-muted-foreground text-xs">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Loading customers…
                    </div>
                  ) : filteredCustomers.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <p className="text-xs text-muted-foreground">
                        No customer found matching &quot;{searchTerm}&quot;
                      </p>
                    </div>
                  ) : (
                    filteredCustomers.map((c) => {
                      const isSelected = selectedCustomer?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCustomer(c)}
                          className={cn(
                            'w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-3',
                            isSelected
                              ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-l-4 border-l-emerald-600'
                              : 'hover:bg-muted/50'
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={cn(
                                'h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold uppercase flex-shrink-0',
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-muted text-muted-foreground'
                              )}
                            >
                              {c.name.slice(0, 2)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-xs text-foreground truncate">
                                {c.name}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground truncate">
                                {c.idNumber && (
                                  <span className="flex items-center gap-1">
                                    <CreditCard className="h-3 w-3" />
                                    {c.idNumber}
                                  </span>
                                )}
                                {c.phoneNumber && (
                                  <span className="flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {c.phoneNumber}
                                  </span>
                                )}
                                {!c.idNumber && !c.phoneNumber && <span>No ID/Phone on file</span>}
                              </div>
                            </div>
                          </div>

                          {isSelected ? (
                            <div className="h-6 w-6 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                              <Check className="h-3.5 w-3.5" />
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100">
                              Select
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Customer Confirmation Alert */}
              {selectedCustomer && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <UserCheck className="h-4 w-4 text-emerald-600" />
                    <div>
                      <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                        Selected: {selectedCustomer.name}
                      </p>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                        {selectedCustomer.idNumber
                          ? `ID: ${selectedCustomer.idNumber}`
                          : 'Will attach new ID images'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-500/20 px-2 py-0.5 rounded-full">
                    Ready to Link
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Navigation Bar */}
        <DialogFooter className="px-6 py-4 border-t bg-muted/20 flex items-center justify-between gap-3 flex-shrink-0">
          {/* STEP 1 CAMERA: FRONT */}
          {step === 'capture_front' && (
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsOpen(false)}
                className="text-xs text-muted-foreground"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={captureFrame}
                disabled={isCapturing}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Camera className="h-4 w-4" />
                Capture Front
              </Button>
            </div>
          )}

          {/* STEP 1 CONFIRM: FRONT */}
          {step === 'confirm_front' && (
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="outline"
                onClick={handleRetakeFront}
                className="gap-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retake Front
              </Button>
              <Button
                type="button"
                onClick={handleConfirmFront}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Looks Sharp — Scan Back
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* STEP 2 CAMERA: BACK */}
          {step === 'capture_back' && (
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep('confirm_front')}
                className="gap-1.5 text-xs text-muted-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
                Back to Front Scan
              </Button>
              <Button
                type="button"
                onClick={captureFrame}
                disabled={isCapturing}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Camera className="h-4 w-4" />
                Capture Back
              </Button>
            </div>
          )}

          {/* STEP 2 CONFIRM: BACK */}
          {step === 'confirm_back' && (
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="outline"
                onClick={handleRetakeBack}
                className="gap-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retake Back
              </Button>
              <Button
                type="button"
                onClick={handleConfirmBack}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {selectedCustomer ? (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Looks Sharp — Save to {selectedCustomer.name.split(' ')[0]}
                  </>
                ) : (
                  <>
                    Looks Sharp — Select Customer
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          )}

          {/* STEP 3 ASSIGN CUSTOMER */}
          {step === 'assign_customer' && (
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep('confirm_back')}
                className="gap-1.5 text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                Review Scans
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={!selectedCustomer || isProcessing}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white min-w-[150px]"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving to Profile…
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Link to {selectedCustomer?.name.split(' ')[0] || 'Customer'}
                  </>
                )}
              </Button>
            </div>
          )}

          {/* SELECT CUSTOMER FIRST MODE */}
          {step === 'select_customer_first' && (
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep('capture_front')}
                className="text-xs text-muted-foreground"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => setStep('capture_front')}
                disabled={!selectedCustomer}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Proceed to Scan ID
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
