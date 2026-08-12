
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { CaptureSession } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Loader2, Camera, RefreshCcw, Check, AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';

export default function CapturePage() {
    const { sessionId } = useParams();
    const router = useRouter();
    const { toast } = useToast();
    const firestore = useFirestore();

    const [activeCapture, setActiveCapture] = useState<'front' | 'back' | 'finished'>('front');
    const [frontImage, setFrontImage] = useState<string | null>(null);
    const [backImage, setBackImage] = useState<string | null>(null);

    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    
    const [isUploading, setIsUploading] = useState(false);

    const sessionRef = useMemoFirebase(() => {
        if (!firestore || !sessionId) return null;
        return doc(firestore, 'capture_sessions', sessionId as string);
    }, [firestore, sessionId]);

    const { data: session, isLoading: isSessionLoading } = useDoc<CaptureSession>(sessionRef);

    // Camera permission and stream management
    useEffect(() => {
        let stream: MediaStream | null = null;
        const getCameraPermission = async () => {
            if (activeCapture === 'finished' || frontImage || backImage) return;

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
    }, [activeCapture, frontImage, backImage]);

    // Handle session state changes (e.g., laptop user cancels)
    useEffect(() => {
        if (session && session.status === 'completed') {
            setActiveCapture('finished');
        }
        if (session === null && !isSessionLoading) {
             toast({
                variant: 'destructive',
                title: 'Session Expired',
                description: 'This capture session is no longer valid. Please start a new one.',
            });
            router.push('/capture');
        }
    }, [session, isSessionLoading, toast, router]);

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

                if (activeCapture === 'front') {
                    setFrontImage(dataUrl);
                } else if (activeCapture === 'back') {
                    setBackImage(dataUrl);
                }
            }
        }
    };
    
    const handleConfirm = async () => {
        if ((activeCapture === 'front' && !frontImage) || (activeCapture === 'back' && !backImage)) return;

        setIsUploading(true);
        try {
            const imageToUpload = activeCapture === 'front' ? frontImage : backImage;
            const arrayBuffer = await (await fetch(imageToUpload!)).arrayBuffer();
            const blob = new Blob([arrayBuffer], { type: 'image/jpeg' });
            const formData = new FormData();
            formData.append('file', blob, 'captured-id.jpg');

            const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
            if (!response.ok) throw new Error('Failed to upload.');
            const { publicUrl } = await response.json();

            if (!sessionRef) throw new Error("Session reference is not available.");
            
            if (activeCapture === 'front') {
                await updateDoc(sessionRef, { frontImageUrl: publicUrl, status: 'pending_back' });
                setActiveCapture('back');
                setFrontImage(null); // Clear image to re-enable camera
            } else if (activeCapture === 'back') {
                await updateDoc(sessionRef, { backImageUrl: publicUrl, status: 'completed' });
                setActiveCapture('finished');
            }
             toast({ title: 'Success', description: `ID image (${activeCapture}) uploaded.` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setIsUploading(false);
        }
    }
    
    const handleRetake = () => {
        if (activeCapture === 'front') setFrontImage(null);
        else if (activeCapture === 'back') setBackImage(null);
    };
    
    const displayedImage = activeCapture === 'front' ? frontImage : backImage;
    
    if (isSessionLoading) {
        return (
            <div className="flex flex-col min-h-screen items-center justify-center bg-background p-4 text-center">
                <Loader2 className="h-8 w-8 animate-spin mb-4" />
                <h1 className="text-xl font-semibold">Loading Capture Session...</h1>
                <p className="text-muted-foreground">Please wait.</p>
            </div>
        )
    }

    if (activeCapture === 'finished' || session?.status === 'completed') {
        return (
            <div className="flex flex-col min-h-screen items-center justify-center bg-background p-4 text-center">
                <Check className="h-16 w-16 text-green-500 bg-green-100 rounded-full p-2 mb-4" />
                <h1 className="text-2xl font-bold">Capture Complete!</h1>
                <p className="text-muted-foreground mt-2 max-w-sm">The ID images have been sent to the laptop. You can now close this window.</p>
            </div>
        );
    }
    
    return (
        <div className="flex flex-col min-h-screen items-center justify-center bg-background p-4">
             <div className="w-full max-w-lg mx-auto space-y-4 text-center">
                <h1 className="text-2xl font-bold">
                    Capture ID Card ({activeCapture === 'front' ? 'Front' : 'Back'})
                </h1>
                <p className="text-muted-foreground">
                    Please align the {activeCapture} of the ID card within the frame.
                </p>

                <div className={cn("relative w-full overflow-hidden rounded-lg bg-black flex items-center justify-center", !displayedImage && "aspect-[16/9]")}>
                    <canvas ref={canvasRef} className="hidden" />

                    {displayedImage ? (
                        <img src={displayedImage} alt={`Captured ID ${activeCapture}`} className="w-full h-auto object-contain" />
                    ) : (
                        <>
                            {/* Video is always rendered, but hidden until permission is granted */}
                            <video ref={videoRef} className={cn("w-full h-full object-cover", !hasCameraPermission && "invisible")} autoPlay playsInline muted />
                            
                            {/* Overlays for loading/error states */}
                            {hasCameraPermission === null && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white">
                                    <Loader2 className="h-8 w-8 animate-spin" />
                                    <p className="mt-2">Requesting camera access...</p>
                                </div>
                            )}
                            {hasCameraPermission === false && (
                                <div className="absolute inset-0 flex items-center justify-center p-4">
                                    <Alert variant="destructive">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>
                                            Please allow camera access in your browser to use this feature.
                                        </AlertDescription>
                                    </Alert>
                                </div>
                            )}
                            
                            {/* The capture guide overlay, shown only when camera is active */}
                            {hasCameraPermission && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <div className="w-[85%] h-[85%] border-4 border-dashed border-white/70 rounded-lg shadow-2xl relative">
                                        <div className="absolute -top-3 -left-3 h-12 w-12 border-t-8 border-l-8 border-white rounded-tl-lg"></div>
                                        <div className="absolute -top-3 -right-3 h-12 w-12 border-t-8 border-r-8 border-white rounded-tr-lg"></div>
                                        <div className="absolute -bottom-3 -left-3 h-12 w-12 border-b-8 border-l-8 border-white rounded-bl-lg"></div>
                                        <div className="absolute -bottom-3 -right-3 h-12 w-12 border-b-8 border-r-8 border-white rounded-br-lg"></div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                 <div className="flex w-full gap-4">
                    {displayedImage ? (
                        <>
                            <Button variant="outline" onClick={handleRetake} className="flex-1" disabled={isUploading}>
                                <RefreshCcw className="mr-2" />
                                Retake
                            </Button>
                             <Button onClick={handleConfirm} className="flex-1" disabled={isUploading}>
                                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2" />}
                                Confirm & Continue
                            </Button>
                        </>
                    ) : (
                        <Button onClick={handleCapture} disabled={!hasCameraPermission} className="w-full">
                            <Camera className="mr-2" />
                            Capture Image
                        </Button>
                    )}
                 </div>
             </div>
        </div>
    )
}
