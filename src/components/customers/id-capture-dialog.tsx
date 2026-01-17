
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
import { Camera, RefreshCcw, Loader2, AlertTriangle, CircleUserRound, Check } from 'lucide-react';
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
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [step, setStep] = useState<'front' | 'back'>('front');
  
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
    let stream: MediaStream | null = null;
    const getCameraPermission = async () => {
        if (!isOpen || capturedImage) return;

        try {
            stream = await navigator.mediaDevices.getUserMedia({ 
                video: { facingMode: 'environment' }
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
            // Native resolution of the video stream
            const videoWidth = video.videoWidth;
            const videoHeight = video.videoHeight;

            // Displayed size of the video element
            const clientWidth = video.clientWidth;
            const clientHeight = video.clientHeight;

            // Calculate the mapping from client pixels to video pixels
            const scaleX = videoWidth / clientWidth;
            const scaleY = videoHeight / clientHeight;

            // The overlay is 85% of the video's client dimensions and centered
            const overlayClientWidth = clientWidth * 0.85;
            const overlayClientHeight = clientHeight * 0.85;
            const overlayClientX = (clientWidth - overlayClientWidth) / 2;
            const overlayClientY = (clientHeight - overlayClientHeight) / 2;

            // Map the overlay dimensions from client space to video space
            const sx = overlayClientX * scaleX;
            const sy = overlayClientY * scaleY;
            const sWidth = overlayClientWidth * scaleX;
            const sHeight = overlayClientHeight * scaleY;

            // Set canvas size to the size of the captured region for high quality
            canvas.width = sWidth;
            canvas.height = sHeight;

            // Draw the cropped portion of the video onto the canvas
            context.drawImage(
                video, // source
                sx,    // source x
                sy,    // source y
                sWidth, // source width
                sHeight, // source height
                0,     // destination x
                0,     // destination y
                sWidth, // destination width
                sHeight // destination height
            );
            
            const dataUrl = canvas.toDataURL('image/jpeg');
            setCapturedImage(dataUrl);
        }
    }
  };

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
          {!capturedImage ? (
            <>
              {hasCameraPermission === null && (
                 <div className="text-center text-muted-foreground space-y-2">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto" />
                    <p>Requesting camera access...</p>
                 </div>
              )}
               {hasCameraPermission === false && (
                    <Alert variant="destructive" className="max-w-sm">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Camera Access Required</AlertTitle>
                        <AlertDescription>
                            Please allow camera access in your browser settings. You may need to refresh the page.
                        </AlertDescription>
                    </Alert>
                )}
               {hasCameraPermission && (
                  <>
                     <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />
                     <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-[85%] h-[85%] border-4 border-dashed border-white/70 rounded-lg shadow-2xl relative">
                           <div className="absolute -top-3 -left-3 h-12 w-12 border-t-8 border-l-8 border-white rounded-tl-lg"></div>
                           <div className="absolute -top-3 -right-3 h-12 w-12 border-t-8 border-r-8 border-white rounded-tr-lg"></div>
                           <div className="absolute -bottom-3 -left-3 h-12 w-12 border-b-8 border-l-8 border-white rounded-bl-lg"></div>
                           <div className="absolute -bottom-3 -right-3 h-12 w-12 border-b-8 border-r-8 border-white rounded-br-lg"></div>
                           <div className="absolute top-4 left-4 h-10 w-16 bg-black/30 flex items-center justify-center rounded-md">
                                <CircleUserRound className="h-8 w-8 text-white/50" />
                           </div>
                        </div>
                     </div>
                  </>
               )}
            </>
          ) : (
             <img src={capturedImage} alt="Captured ID" className="w-full h-auto max-h-[60vh] object-contain" />
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>
        
        <DialogFooter>
          {capturedImage ? (
            <div className='flex w-full justify-between'>
               <Button variant="outline" onClick={handleRetake}>
                <RefreshCcw className="mr-2" />
                Retake
              </Button>
              <Button onClick={handleConfirm} disabled={isUploading}>
                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2" />}
                {step === 'front' ? 'Confirm Front' : 'Confirm & Finish'}
              </Button>
            </div>
          ) : (
            <Button onClick={handleCapture} disabled={!hasCameraPermission}>
              <Camera className="mr-2" />
              Capture Image
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
