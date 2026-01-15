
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
                    video: { facingMode: 'environment' }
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
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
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
            const blob = await (await fetch(imageToUpload!)).blob();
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

                <div className="relative w-full aspect-[16/9] overflow-hidden rounded-lg bg-black flex items-center justify-center">
                    {!displayedImage ? (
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
                                        Please allow camera access in your browser to use this feature.
                                    </AlertDescription>
                                </Alert>
                            )}
                            {hasCameraPermission && <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />}
                        </>
                    ) : (
                         <img src={displayedImage} alt={`Captured ID ${activeCapture}`} className="w-full h-full object-contain" />
                    )}
                    <canvas ref={canvasRef} className="hidden" />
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
