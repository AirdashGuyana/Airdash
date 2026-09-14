'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Customer } from '@/lib/types';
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
  ChevronLeft,
  Phone,
  CreditCard,
  X,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { cn } from '@/lib/utils';
import {
  ID_CARD_ASPECT_RATIO,
  TARGET_SCAN_WIDTH,
  TARGET_SCAN_HEIGHT,
  enhanceDocumentImage,
} from '@/lib/document-scanner-engine';

export type ScannerStep =
  | 'capture_front'
  | 'confirm_front'
  | 'capture_back'
  | 'confirm_back'
  | 'assign_customer';

interface QuickIdCaptureDialogProps {
  children: React.ReactNode;
}

// Audio shutter sound synthesizer via Web Audio API
function playShutterSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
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

  // Camera states
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  // Stop camera helper
  const stopCamera = useCallback(() => {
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

  // Flip camera between back/front
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  // Reset state on open/close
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
    }
  }, [isOpen, stopCamera]);

  // Camera stream activation when in capture steps
  const isCameraActive = isOpen && (step === 'capture_front' || step === 'capture_back');

  useEffect(() => {
    if (isCameraActive) {
      startCamera();
    } else {
      stopCamera();
    }
  }, [isCameraActive, facingMode, startCamera, stopCamera]);

  // Auto-focus search input when reaching assign_customer
  useEffect(() => {
    if (step === 'assign_customer') {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [step]);

  /**
   * Manual Frame Capture:
   * Extracts the exact visible ID-ratio crop matching what the user sees in the viewfinder.
   * Runs document enhancement (whitening & contrast boost) and produces clean 1200x757 scan.
   */
  const handleManualCapture = useCallback(() => {
    if (isCapturing) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;

    setIsCapturing(true);
    setShutterFlash(true);
    playShutterSound();
    if (typeof window !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(30);
      } catch {
        // Vibrate optional
      }
    }
    setTimeout(() => setShutterFlash(false), 150);

    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) throw new Error('Video feed unavailable');

      // The container has exact aspect ratio ID_CARD_ASPECT_RATIO (85.6/53.98 ~ 1.5858)
      // Since video is displayed with object-cover, calculate the exact visible crop
      let cropWidth: number;
      let cropHeight: number;
      let cropX: number;
      let cropY: number;

      const videoAspect = vw / vh;
      if (videoAspect > ID_CARD_ASPECT_RATIO) {
        // Video is wider than the ID card box; crop sides
        cropHeight = vh;
        cropWidth = vh * ID_CARD_ASPECT_RATIO;
        cropX = (vw - cropWidth) / 2;
        cropY = 0;
      } else {
        // Video is taller than the ID card box; crop top/bottom
        cropWidth = vw;
        cropHeight = vw / ID_CARD_ASPECT_RATIO;
        cropX = 0;
        cropY = (vh - cropHeight) / 2;
      }

      // Render to target canvas with standard ID-1 card dimensions (1200 x 757)
      const canvas = document.createElement('canvas');
      canvas.width = TARGET_SCAN_WIDTH;
      canvas.height = TARGET_SCAN_HEIGHT;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas initialization failed');

      // Draw the exact visible area
      ctx.drawImage(
        video,
        cropX,
        cropY,
        cropWidth,
        cropHeight,
        0,
        0,
        TARGET_SCAN_WIDTH,
        TARGET_SCAN_HEIGHT
      );

      // Enhance scan: paper whitening, adaptive contrast, text sharpening
      const rawImageData = ctx.getImageData(0, 0, TARGET_SCAN_WIDTH, TARGET_SCAN_HEIGHT);
      const enhanced = enhanceDocumentImage(rawImageData);
      ctx.putImageData(enhanced, 0, 0);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);

      if (step === 'capture_front') {
        setFrontImage(dataUrl);
        setStep('confirm_front');
      } else if (step === 'capture_back') {
        setBackImage(dataUrl);
        setStep('confirm_back');
      }
    } catch (err) {
      console.error('Manual capture error:', err);
      toast({
        variant: 'destructive',
        title: 'Capture Failed',
        description: 'Could not capture image. Please try again.',
      });
    } finally {
      setIsCapturing(false);
    }
  }, [isCapturing, step, toast]);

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

  // Save to customer
  const handleSave = async () => {
    if (!firestore || !user || !selectedCustomer || !frontImage || !backImage) {
      toast({
        variant: 'destructive',
        title: 'Missing Scans',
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
        details: `Updated ID images for ${selectedCustomer.name} via ID Scanner Sheet.`,
      });

      toast({
        title: 'ID Linked Successfully',
        description: `Front & back scans saved to ${selectedCustomer.name}.`,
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

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>{children}</SheetTrigger>

      <SheetContent
        side="bottom"
        className="h-auto max-h-[94dvh] w-full sm:max-w-lg sm:mx-auto rounded-t-3xl p-0 flex flex-col overflow-hidden bg-background shadow-2xl border-t border-border/40 focus:outline-none"
      >
        {/* Mobile drag handle */}
        <div className="w-12 h-1 rounded-full bg-muted-foreground/30 mx-auto mt-2.5 mb-1 shrink-0" />

        {/* Sheet Header */}
        <SheetHeader className="px-5 pt-2 pb-3 border-b bg-muted/20 flex-shrink-0 text-left">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20 flex-shrink-0">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    {step === 'capture_front' || step === 'confirm_front'
                      ? 'Step 1 • Front'
                      : step === 'capture_back' || step === 'confirm_back'
                      ? 'Step 2 • Back'
                      : 'Step 3 • Link Customer'}
                  </span>
                </div>
                <SheetTitle className="text-sm font-bold tracking-tight text-foreground truncate mt-0.5">
                  {step === 'capture_front' && 'Scan Front of ID Card'}
                  {step === 'confirm_front' && 'Review Front of ID'}
                  {step === 'capture_back' && 'Scan Back of ID Card'}
                  {step === 'confirm_back' && 'Review Back of ID'}
                  {step === 'assign_customer' && 'Link ID to Customer Profile'}
                </SheetTitle>
              </div>
            </div>

            {/* Quick Torch & Camera Flip in header when camera is active */}
            {isCameraActive && (
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {hasTorch && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleTorch}
                    className={cn(
                      'h-8 w-8 p-0 rounded-full transition active:scale-95',
                      torchOn ? 'bg-amber-400 text-black border-amber-400' : 'text-muted-foreground'
                    )}
                    title="Toggle Torch"
                  >
                    {torchOn ? <Zap className="h-4 w-4" /> : <ZapOff className="h-4 w-4" />}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleFacingMode}
                  className="h-8 w-8 p-0 rounded-full text-muted-foreground transition active:scale-95"
                  title="Switch Camera"
                >
                  <SwitchCamera className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
          <SheetDescription className="text-xs text-muted-foreground mt-0.5 truncate">
            {step === 'capture_front' && 'Align front of ID card to fill the frame exactly.'}
            {step === 'confirm_front' && 'Check that photo, name, and details are sharp.'}
            {step === 'capture_back' && 'Flip card over and fill the frame.'}
            {step === 'confirm_back' && 'Check that barcode, signature, and details are sharp.'}
            {step === 'assign_customer' && 'Select customer profile to attach these scans.'}
          </SheetDescription>
        </SheetHeader>

        {/* Shutter Flash Animation */}
        {shutterFlash && (
          <div className="absolute inset-0 bg-white z-[9999] pointer-events-none transition-opacity duration-150" />
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 flex flex-col items-center justify-center">
          {/* CAMERA CAPTURE VIEW: EXACT ID CARD RATIO BOX */}
          {(step === 'capture_front' || step === 'capture_back') && (
            <div className="w-full flex flex-col items-center justify-center space-y-4">
              {cameraError ? (
                <div className="flex flex-col items-center justify-center p-6 text-center max-w-xs bg-muted/30 rounded-2xl border">
                  <AlertCircle className="w-8 h-8 text-rose-500 mb-2" />
                  <p className="text-xs font-semibold mb-1">Camera Unavailable</p>
                  <p className="text-[11px] text-muted-foreground mb-3">{cameraError}</p>
                  <Button size="sm" onClick={startCamera} className="text-xs h-8">
                    Retry Camera
                  </Button>
                </div>
              ) : (
                <>
                  {/* EXACT ID RATIO CAMERA BOX (aspect-[85.6/53.98]) */}
                  <div className="relative w-full max-w-[340px] sm:max-w-[380px] aspect-[85.6/53.98] rounded-2xl border-2 border-emerald-500/80 shadow-2xl overflow-hidden bg-black flex items-center justify-center">
                    {/* Live Video Feed strictly cropped to ID card ratio */}
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover select-none pointer-events-none"
                    />

                    {/* Corner Bracket Reticles */}
                    <span className="absolute top-2 left-2 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl pointer-events-none drop-shadow-md" />
                    <span className="absolute top-2 right-2 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl pointer-events-none drop-shadow-md" />
                    <span className="absolute bottom-2 left-2 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl pointer-events-none drop-shadow-md" />
                    <span className="absolute bottom-2 right-2 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl pointer-events-none drop-shadow-md" />

                    {/* Subtle Overlay Guide Label */}
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 pointer-events-none">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-white/90 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/20 whitespace-nowrap shadow">
                        {step === 'capture_front' ? 'Fill frame with Front' : 'Fill frame with Back'}
                      </span>
                    </div>
                  </div>

                  {/* Tactile Manual Shutter Button */}
                  <div className="flex flex-col items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleManualCapture}
                      disabled={isCapturing}
                      className="h-16 w-16 rounded-full border-4 border-emerald-500/30 p-1 flex items-center justify-center transition-all active:scale-90 group focus:outline-none"
                      title="Capture ID"
                    >
                      <div className="h-full w-full rounded-full bg-emerald-600 group-hover:bg-emerald-500 transition-colors flex items-center justify-center text-white shadow-lg">
                        <Camera className="h-6 w-6" />
                      </div>
                    </button>
                    <span className="text-xs font-semibold text-foreground">
                      Tap to Capture {step === 'capture_front' ? 'Front' : 'Back'}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          {/* CONFIRM FRONT PREVIEW */}
          {step === 'confirm_front' && frontImage && (
            <div className="w-full flex flex-col items-center justify-center space-y-4">
              <div className="relative w-full max-w-[340px] sm:max-w-[380px] aspect-[85.6/53.98] rounded-2xl border-2 border-emerald-500/60 shadow-xl overflow-hidden bg-black">
                <img
                  src={frontImage}
                  alt="Scanned Front of ID"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  <span>Enhanced Scan</span>
                </div>
                <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/75 text-[10px] text-white font-bold uppercase tracking-wider">
                  Front Side
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 w-full max-w-xs">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFrontImage(null);
                    setStep('capture_front');
                  }}
                  className="flex-1 gap-1.5 text-xs h-10 rounded-xl"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retake
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStep('capture_back')}
                  className="flex-1 gap-1.5 text-xs h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Next: Scan Back
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* CONFIRM BACK PREVIEW */}
          {step === 'confirm_back' && backImage && (
            <div className="w-full flex flex-col items-center justify-center space-y-4">
              <div className="relative w-full max-w-[340px] sm:max-w-[380px] aspect-[85.6/53.98] rounded-2xl border-2 border-emerald-500/60 shadow-xl overflow-hidden bg-black">
                <img
                  src={backImage}
                  alt="Scanned Back of ID"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  <span>Enhanced Scan</span>
                </div>
                <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/75 text-[10px] text-white font-bold uppercase tracking-wider">
                  Back Side
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 w-full max-w-xs">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setBackImage(null);
                    setStep('capture_back');
                  }}
                  className="flex-1 gap-1.5 text-xs h-10 rounded-xl"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retake
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStep('assign_customer')}
                  className="flex-1 gap-1.5 text-xs h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Link Customer
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: LINK TO CUSTOMER (INTUITIVE & MOBILE-OPTIMIZED) */}
          {step === 'assign_customer' && (
            <div className="w-full space-y-4">
              {/* Dual Previews */}
              <div className="grid grid-cols-2 gap-2.5">
                {frontImage && (
                  <div className="relative aspect-[85.6/53.98] rounded-xl overflow-hidden border shadow-sm bg-black">
                    <img
                      src={frontImage}
                      alt="Front ID"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1.5 text-[9px] font-bold uppercase tracking-wider text-white bg-black/70 px-1.5 py-0.5 rounded">
                      Front
                    </span>
                  </div>
                )}
                {backImage && (
                  <div className="relative aspect-[85.6/53.98] rounded-xl overflow-hidden border shadow-sm bg-black">
                    <img
                      src={backImage}
                      alt="Back ID"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1.5 text-[9px] font-bold uppercase tracking-wider text-white bg-black/70 px-1.5 py-0.5 rounded">
                      Back
                    </span>
                  </div>
                )}
              </div>

              {/* Customer Search Bar */}
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  placeholder="Search customer name, ID, or phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-8 h-10 text-xs rounded-xl"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Customer Matching List */}
              <div className="border rounded-2xl overflow-hidden bg-card">
                <div className="max-h-48 overflow-y-auto divide-y">
                  {areCustomersLoading ? (
                    <div className="flex items-center justify-center p-6 text-muted-foreground text-xs">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Loading customers…
                    </div>
                  ) : filteredCustomers.length === 0 ? (
                    <div className="p-6 text-center">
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
                            'w-full text-left px-3.5 py-2.5 transition-colors flex items-center justify-between gap-3',
                            isSelected
                              ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-l-4 border-l-emerald-600'
                              : 'hover:bg-muted/50'
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={cn(
                                'h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold uppercase flex-shrink-0',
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
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground truncate">
                                {c.idNumber && (
                                  <span className="flex items-center gap-0.5">
                                    <CreditCard className="h-3 w-3" />
                                    {c.idNumber}
                                  </span>
                                )}
                                {c.phoneNumber && (
                                  <span className="flex items-center gap-0.5">
                                    <Phone className="h-3 w-3" />
                                    {c.phoneNumber}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isSelected && (
                            <div className="h-5 w-5 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
                              <Check className="h-3 w-3" />
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Customer Card & Save Button */}
              <div className="pt-1 flex flex-col gap-2">
                {selectedCustomer ? (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                      <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-100 truncate">
                        Link ID to: {selectedCustomer.name}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-500/20 px-2 py-0.5 rounded-full shrink-0">
                      Selected
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground text-center">
                    Select a customer from the list above to save and link the ID
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setStep('confirm_back')}
                    className="gap-1 text-xs h-10 rounded-xl"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSave}
                    disabled={!selectedCustomer || isProcessing}
                    className="flex-1 gap-2 text-xs h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving & Uploading…
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4" />
                        Save ID to {selectedCustomer?.name.split(' ')[0] || 'Customer'}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
