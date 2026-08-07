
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
import { Camera, RefreshCcw, Loader2, AlertTriangle, Check, FileSpreadsheet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { cn } from '@/lib/utils';
import { useAutoCapture } from '@/hooks/use-auto-capture';

interface IdCaptureDialogProps {
  onCaptureComplete: (images: { front: string, back: string }) => void;
  isUploading: boolean;
  children: React.ReactNode;
}

export function IdCaptureDialog({ onCaptureComplete, isUploading, children }: IdCaptureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [step, setStep] = useState<'front' | 'back'>('front');
  const [showFlash, setShowFlash] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { toast } = useToast();

  // Reset state when dialog opens/closes
  useEffect(() => {
    if (!isOpen) {
      setCapturedImage(null);
      setFrontImage(null);
      setStep('front');
      setHasCameraPermission(null);
    }
  }, [isOpen]);

  // Manage camera stream
  useEffect(() => {
    if (!isOpen || capturedImage) {
      return;
    }
      
    let stream: MediaStream | null = null;
    const getCameraPermission = async () => {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    facingMode: 'environment',
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                }
            });
            setHasCameraPermission(true);
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        } catch (error) {
            console.error('Error accessing camera:', error);
            setHasCameraPermission(false);
            toast({
                variant: 'destructive',
                title: 'Camera Access Denied',
                description: 'Please enable camera permissions in your browser settings.',
            });
        }
    };

    getCameraPermission();

    return () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    };
  }, [isOpen, capturedImage, toast]);

  const handleCapture = () => {
    if (videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        
        if (context) {
            const videoWidth = video.videoWidth;
            const videoHeight = video.videoHeight;

            // Set canvas size to the full video stream resolution for maximum quality
            canvas.width = videoWidth;
            canvas.height = videoHeight;

            // Draw the full video frame onto the canvas (no cropping)
            context.drawImage(video, 0, 0, videoWidth, videoHeight);
            
            const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
            setCapturedImage(dataUrl);

            // Shutter screen flash effect
            setShowFlash(true);
            setTimeout(() => setShowFlash(false), 250);
        }
    }
  };

  const { autoCaptureEnabled, setAutoCaptureEnabled, isStable, progress, resetAutoCapture } = useAutoCapture({
    videoRef,
    active: isOpen && !capturedImage && hasCameraPermission === true,
    onCapture: handleCapture
  });

  const handleRetake = () => {
    setCapturedImage(null);
  };

  const handleConfirm = () => {
    if (!capturedImage) return;

    if (step === 'front') {
        setFrontImage(capturedImage);
        setCapturedImage(null); // Clear temp image to show video again
        setStep('back');
    } else { // step === 'back'
        if (frontImage) {
            onCaptureComplete({ front: frontImage, back: capturedImage });
            setIsOpen(false);
        }
    }
  };
  
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-2xl w-full">
        <DialogHeader>
          <DialogTitle>Capture ID Card ({step === 'front' ? 'Front' : 'Back'})</DialogTitle>
          <DialogDescription>
            Align the {step} of the ID card within the overlay and capture the image.
          </DialogDescription>
        </DialogHeader>
        
        <div className={cn("relative w-full overflow-hidden rounded-lg bg-black flex items-center justify-center", !capturedImage && "aspect-[16/9]")}>
            <canvas ref={canvasRef} className="hidden" />

            {/* Flash Overlay Effect */}
            <div className={cn("absolute inset-0 bg-white transition-opacity duration-200 z-50 pointer-events-none", showFlash ? "opacity-100" : "opacity-0")} />

            {capturedImage ? (
                <img src={capturedImage} alt="Captured ID" className="w-full h-auto object-contain" />
            ) : (
                <>
                    {/* Video is always rendered, but hidden until permission is granted */}
                    <video ref={videoRef} className={cn("w-full h-full object-cover", !hasCameraPermission && "invisible")} autoPlay playsInline muted />

                    {/* Loading and Error states as overlays */}
                    {hasCameraPermission === null && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white">
                            <Loader2 className="h-8 w-8 animate-spin" />
                            <p className="mt-2 text-xs">Requesting camera access...</p>
                        </div>
                    )}
                    {hasCameraPermission === false && (
                        <div className="absolute inset-0 flex items-center justify-center p-4">
                            <Alert variant="destructive">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>Camera Access Required</AlertTitle>
                                <AlertDescription>
                                    Please allow camera access in your browser settings. You may need to refresh the page.
                                </AlertDescription>
                            </Alert>
                        </div>
                    )}
                    
                    {/* The capture guide overlay, shown only when camera is active */}
                    {hasCameraPermission && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-4">
                            <div className={cn(
                              "w-[85%] sm:w-[80%] aspect-[1.58] border-4 border-dashed rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.8)] relative transition-all duration-300",
                              isStable ? "border-emerald-400 scale-[1.02]" : "border-white/50"
                            )}>
                                {/* Corner Accents */}
                                <div className={cn("absolute -top-3 -left-3 h-12 w-12 border-t-8 border-l-8 rounded-tl-xl transition-colors duration-300", isStable ? "border-emerald-400" : "border-white")}></div>
                                <div className={cn("absolute -top-3 -right-3 h-12 w-12 border-t-8 border-r-8 rounded-tr-xl transition-colors duration-300", isStable ? "border-emerald-400" : "border-white")}></div>
                                <div className={cn("absolute -bottom-3 -left-3 h-12 w-12 border-b-8 border-l-8 rounded-bl-xl transition-colors duration-300", isStable ? "border-emerald-400" : "border-white")}></div>
                                <div className={cn("absolute -bottom-3 -right-3 h-12 w-12 border-b-8 border-r-8 rounded-br-xl transition-colors duration-300", isStable ? "border-emerald-400" : "border-white")}></div>

                                {/* Pulsating guide text inside target */}
                                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/15">
                                  {autoCaptureEnabled ? (
                                    <>
                                      <div className={cn(
                                        "px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest text-white shadow-md flex items-center gap-1.5 transition-all duration-300",
                                        isStable ? "bg-emerald-600 scale-105" : "bg-black/45"
                                      )}>
                                        {isStable ? (
                                          <>
                                            <Loader2 className="h-3 w-3 animate-spin text-white" />
                                            Capturing in {Math.max(1, Math.ceil((100 - progress) / 66))}s...
                                          </>
                                        ) : (
                                          "Hold Still..."
                                        )}
                                      </div>
                                      {isStable && (
                                        <div className="w-[60%] bg-white/20 h-1.5 rounded-full overflow-hidden shadow-inner mt-1">
                                          <div className="bg-emerald-400 h-full rounded-full transition-all duration-75" style={{ width: `${progress}%` }} />
                                        </div>
                                      )}
                                    </>
                                  ) : (
                                    <span className="px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-black/45 text-white">
                                      Ready to Capture
                                    </span>
                                  )}
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
        
        <DialogFooter>
          {capturedImage ? (
            <div className='flex w-full justify-between'>
               <Button variant="outline" onClick={handleRetake}>
                <RefreshCcw className="mr-2 h-4 w-4" />
                Retake
              </Button>
              <Button onClick={handleConfirm} disabled={isUploading}>
                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                {step === 'front' ? 'Confirm Front' : 'Confirm & Finish'}
              </Button>
            </div>
          ) : (
            <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAutoCaptureEnabled(!autoCaptureEnabled)}
                className="text-xs h-9 px-3 gap-1.5 w-full sm:w-auto"
              >
                <div className={cn("h-2.5 w-2.5 rounded-full transition-all duration-300", autoCaptureEnabled ? "bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse" : "bg-zinc-400")} />
                {autoCaptureEnabled ? "Auto-Capture Mode: ON" : "Auto-Capture Mode: OFF"}
              </Button>
              <Button onClick={handleCapture} disabled={!hasCameraPermission} className="w-full sm:w-auto">
                <Camera className="mr-2 h-4 w-4" />
                Capture Manually
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
