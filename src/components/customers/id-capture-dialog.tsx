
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
import { Camera, RefreshCcw, Loader2, AlertTriangle, Check, ChevronLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { cn } from '@/lib/utils';

interface IdCaptureDialogProps {
  onCaptureComplete: (images: { front: string, back: string }) => void;
  isUploading: boolean;
  children: React.ReactNode;
}

export function IdCaptureDialog({ onCaptureComplete, isUploading, children }: IdCaptureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [step, setStep] = useState<'front' | 'back'>('front');
  const [showFlash, setShowFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const { toast } = useToast();

  // Start camera when dialog opens; clean up when it closes
  useEffect(() => {
    if (!isOpen) {
      // Stop camera and reset all state
      stopCamera();
      setFrontImage(null);
      setBackImage(null);
      setStep('front');
      setHasCameraPermission(null);
      return;
    }

    startCamera();
  }, [isOpen]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      streamRef.current = stream;
      setHasCameraPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setHasCameraPermission(false);
      toast({
        variant: 'destructive',
        title: 'Camera Access Denied',
        description: 'Please enable camera permissions in your browser settings.',
      });
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  // Re-attach live stream to video when stepping back to a capture step
  const reattachStream = () => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cw = video.clientWidth;
    const ch = video.clientHeight;
    if (!vw || !cw) return;

    // Scale from display coords to actual video resolution
    const scaleX = vw / cw;
    const scaleY = vh / ch;

    // Crop to the 80%-wide, aspect-[1.58] card overlay (centred)
    const ow = cw * 0.80;
    const oh = ow / 1.58;
    const ox = (cw - ow) / 2;
    const oy = (ch - oh) / 2;

    canvas.width  = ow * scaleX;
    canvas.height = oh * scaleY;
    ctx.drawImage(video, ox * scaleX, oy * scaleY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

    if (step === 'front') {
      setFrontImage(dataUrl);
    } else {
      setBackImage(dataUrl);
    }

    // Shutter flash
    setShowFlash(true);
    setTimeout(() => setShowFlash(false), 200);
  };

  const handleRetake = () => {
    if (step === 'front') setFrontImage(null);
    else setBackImage(null);
    reattachStream();
  };

  const handleConfirmFront = () => {
    setStep('back');
    // Camera stream is still running — just let video element reattach
    reattachStream();
  };

  const handleFinish = () => {
    if (!frontImage || !backImage) return;
    onCaptureComplete({ front: frontImage, back: backImage });
    setIsOpen(false);
  };

  const currentImage = step === 'front' ? frontImage : backImage;
  const showVideo = !currentImage;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="max-w-2xl w-full gap-0 p-0 overflow-hidden rounded-2xl">
        {/* Step header */}
        <DialogHeader className="px-6 pt-5 pb-3">
          <div className="flex items-center gap-3">
            {/* Step indicators */}
            <div className="flex items-center gap-1.5">
              <div className={cn("h-2 w-8 rounded-full transition-colors", step === 'front' ? 'bg-primary' : 'bg-emerald-500')} />
              <div className={cn("h-2 w-8 rounded-full transition-colors", step === 'back' ? 'bg-primary' : 'bg-muted')} />
            </div>
            <DialogTitle className="text-base font-semibold">
              {step === 'front' ? 'Step 1 — Scan Front of ID' : 'Step 2 — Scan Back of ID'}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs mt-1">
            {step === 'front'
              ? 'Place the front of the ID flat inside the frame, then tap Capture.'
              : 'Flip the ID and align the back inside the frame, then tap Capture.'}
          </DialogDescription>
        </DialogHeader>

        {/* Camera / image area */}
        <div className="relative w-full aspect-[16/9] bg-black overflow-hidden">
          <canvas ref={canvasRef} className="hidden" />

          {/* Flash effect */}
          <div className={cn('absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-150', showFlash ? 'opacity-100' : 'opacity-0')} />

          {/* Live camera feed */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn('absolute inset-0 w-full h-full object-cover', (!hasCameraPermission || !showVideo) && 'invisible')}
          />

          {/* Captured image preview */}
          {currentImage && (
            <img src={currentImage} alt="Captured ID" className="absolute inset-0 w-full h-full object-contain bg-black" />
          )}

          {/* Loading overlay */}
          {hasCameraPermission === null && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white gap-2">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-xs font-medium">Starting camera…</p>
            </div>
          )}

          {/* Permission denied */}
          {hasCameraPermission === false && (
            <div className="absolute inset-0 flex items-center justify-center p-6">
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Camera Access Required</AlertTitle>
                <AlertDescription>
                  Please allow camera access in your browser settings and refresh the page.
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* ID card overlay guide — only when camera is live */}
          {hasCameraPermission && showVideo && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {/* Dark vignette outside the card zone */}
              <div className="absolute inset-0 bg-black/40" />
              {/* Card cutout */}
              <div className="relative w-[80%] aspect-[1.58] z-10">
                {/* Clear window */}
                <div className="absolute inset-0 rounded-xl border-2 border-white/80 bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                {/* Corner brackets */}
                <span className="absolute -top-1 -left-1 h-7 w-7 border-t-4 border-l-4 border-white rounded-tl-lg" />
                <span className="absolute -top-1 -right-1 h-7 w-7 border-t-4 border-r-4 border-white rounded-tr-lg" />
                <span className="absolute -bottom-1 -left-1 h-7 w-7 border-b-4 border-l-4 border-white rounded-bl-lg" />
                <span className="absolute -bottom-1 -right-1 h-7 w-7 border-b-4 border-r-4 border-white rounded-br-lg" />
                {/* Label */}
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/80 bg-black/30 px-2 py-0.5 rounded-full whitespace-nowrap">
                    Align ID here
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <DialogFooter className="px-6 py-4 border-t bg-muted/30">
          {currentImage ? (
            // Image preview state: retake or confirm
            <div className="flex w-full items-center justify-between gap-3">
              <Button variant="outline" onClick={handleRetake} className="gap-2">
                <RefreshCcw className="h-4 w-4" />
                Retake
              </Button>

              {step === 'front' ? (
                <Button onClick={handleConfirmFront} className="gap-2">
                  <Check className="h-4 w-4" />
                  Looks Good — Scan Back
                </Button>
              ) : (
                <Button onClick={handleFinish} disabled={isUploading} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                  {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {isUploading ? 'Uploading…' : 'Done — Save Both Images'}
                </Button>
              )}
            </div>
          ) : (
            // Camera live state: back button (if on step 2) + capture
            <div className="flex w-full items-center justify-between gap-3">
              {step === 'back' && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 text-muted-foreground"
                  onClick={() => { setStep('front'); setBackImage(null); reattachStream(); }}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Redo Front
                </Button>
              )}
              <Button
                onClick={handleCapture}
                disabled={!hasCameraPermission}
                className={cn('gap-2', step === 'front' && 'ml-auto')}
              >
                <Camera className="h-4 w-4" />
                Capture {step === 'front' ? 'Front' : 'Back'}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
