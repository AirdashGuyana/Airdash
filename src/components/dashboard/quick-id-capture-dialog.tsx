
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
import { useState, useMemo, useEffect, useRef } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, doc, updateDoc } from 'firebase/firestore';
import { Loader2, Camera, RefreshCcw, Check, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import Image from 'next/image';
import { cn } from '@/lib/utils';

// Step definition for the dialog flow
type CaptureStep = 'capture_front' | 'confirm_front' | 'capture_back' | 'confirm_back' | 'assign_customer';

interface QuickIdCaptureDialogProps {
  children: React.ReactNode;
}

export function QuickIdCaptureDialog({ children }: QuickIdCaptureDialogProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [step, setStep] = useState<CaptureStep>('capture_front');
    const [frontImage, setFrontImage] = useState<string | null>(null);
    const [backImage, setBackImage] = useState<string | null>(null);

    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();

    // Reset state when dialog opens or closes
    useEffect(() => {
        if (!isOpen) {
            setStep('capture_front');
            setFrontImage(null);
            setBackImage(null);
            setSelectedCustomer(null);
            setSearchTerm('');
            setIsProcessing(false);
            setHasCameraPermission(null);
        }
    }, [isOpen]);
    
    // Camera permission and stream management
    useEffect(() => {
        let stream: MediaStream | null = null;
        
        const needsCamera = isOpen && (step === 'capture_front' || step === 'capture_back');
        if (!needsCamera) {
             if (videoRef.current && videoRef.current.srcObject) {
                (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
                videoRef.current.srcObject = null;
            }
            return;
        }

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
            }
        };

        getCameraPermission();

        return () => {
            if (stream) {
                stream.getTracks().forEach(track => track.stop());
            }
             if (videoRef.current && videoRef.current.srcObject) {
                (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
                videoRef.current.srcObject = null;
            }
        };
    }, [isOpen, step]);
    
    // Customer search logic
    const customersQuery = useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore]);
    const { data: allCustomers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

    const filteredCustomers = useMemo(() => {
        if (!allCustomers) return [];
        if (!searchTerm) return allCustomers;
        return allCustomers.filter(c => 
            c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (c.idNumber && c.idNumber.toLowerCase().includes(searchTerm.toLowerCase()))
        );
    }, [allCustomers, searchTerm]);

    // Capture logic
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

                if (step === 'capture_front') {
                    setFrontImage(dataUrl);
                    setStep('confirm_front');
                } else if (step === 'capture_back') {
                    setBackImage(dataUrl);
                    setStep('confirm_back');
                }
            }
        }
    };
    
    // Flow control logic
    const handleRetake = () => {
        if (step === 'confirm_front') {
            setFrontImage(null);
            setStep('capture_front');
        } else if (step === 'confirm_back') {
            setBackImage(null);
            setStep('capture_back');
        }
    }

    const handleConfirm = () => {
        if (step === 'confirm_front') {
            setStep('capture_back');
        } else if (step === 'confirm_back') {
            setStep('assign_customer');
        }
    }

    // Final save logic
    const handleSave = async () => {
        if (!firestore || !user || !selectedCustomer || !frontImage || !backImage) {
            toast({ variant: 'destructive', title: 'Error', description: 'Missing required information.' });
            return;
        }

        setIsProcessing(true);

        const uploadImage = async (dataUrl: string, side: 'front' | 'back') => {
            const blob = await(await fetch(dataUrl)).blob();
            const formData = new FormData();
            formData.append('file', blob, 'captured-id.jpg');

            const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
            if (!response.ok) {
                throw new Error(`Failed to upload ${side} image.`);
            }
            const { publicUrl } = await response.json();
            return publicUrl;
        };

        try {
            const [frontUrl, backUrl] = await Promise.all([
                uploadImage(frontImage, 'front'),
                uploadImage(backImage, 'back')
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
              details: `Updated ID images for ${selectedCustomer.name} via Quick Capture.`
            });

            toast({ title: 'Success', description: `ID images for ${selectedCustomer.name} have been updated.` });
            setIsOpen(false);

        } catch (error) {
            toast({ variant: 'destructive', title: 'Save Failed', description: (error as Error).message });
            setIsProcessing(false);
        }
    }

    const getTitle = () => {
        switch(step) {
            case 'capture_front':
            case 'confirm_front':
                return 'Step 1: Capture ID Front';
            case 'capture_back':
            case 'confirm_back':
                return 'Step 2: Capture ID Back';
            case 'assign_customer':
                return 'Step 3: Assign to Customer';
            default:
                return 'Quick ID Capture';
        }
    }
    
    const displayedImage = step === 'confirm_front' ? frontImage : (step === 'confirm_back' ? backImage : null);

    const renderContent = () => {
        if (step === 'capture_front' || step === 'capture_back') {
            return (
                <div className="relative w-full aspect-[16/9] overflow-hidden rounded-lg bg-black flex items-center justify-center">
                    <canvas ref={canvasRef} className="hidden" />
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
                </div>
            )
        }
        
        if (step === 'confirm_front' || step === 'confirm_back') {
            return (
                 <div className="relative w-full rounded-lg bg-black flex items-center justify-center">
                    {displayedImage && <img src={displayedImage} alt="Captured ID" className="w-full h-auto object-contain" />}
                 </div>
            )
        }

        if (step === 'assign_customer') {
            return (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                       {frontImage && (
                            <div className="relative aspect-video w-full">
                                <Image src={frontImage} alt="Front of ID" fill className="rounded-md border object-cover" />
                            </div>
                        )}
                        {backImage && (
                            <div className="relative aspect-video w-full">
                                <Image src={backImage} alt="Back of ID" fill className="rounded-md border object-cover" />
                            </div>
                        )}
                    </div>
                    <Input
                        placeholder="Search for customer by name or ID..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="mt-1"
                    />
                     <div className="border rounded-md">
                         <div className="p-1 max-h-48 overflow-y-auto">
                             {areCustomersLoading ? (
                                 <div className="flex items-center justify-center h-full text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin mr-2" />Loading...</div>
                             ) : (
                                <>
                                {filteredCustomers.map(c => (
                                    <button
                                        key={c.id}
                                        onClick={() => setSelectedCustomer(c)}
                                        className={cn('w-full text-left p-2 rounded-md', selectedCustomer?.id === c.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
                                    >
                                        <p className="font-medium">{c.name}</p>
                                        <p className="text-xs text-muted-foreground">{c.idNumber}</p>
                                    </button>
                                ))}
                                {filteredCustomers.length === 0 && (
                                    <p className="text-center text-sm text-muted-foreground p-4">No customers found.</p>
                                )}
                                </>
                             )}
                         </div>
                    </div>
                    {selectedCustomer && (
                        <Alert>
                            <AlertTitle>Selected Customer</AlertTitle>
                            <AlertDescription>
                                Images will be assigned to <strong>{selectedCustomer.name}</strong>.
                            </AlertDescription>
                        </Alert>
                    )}
                </div>
            )
        }
    }
    
    const renderFooter = () => {
        if (step === 'capture_front' || step === 'capture_back') {
            return <Button onClick={handleCapture} disabled={!hasCameraPermission || isProcessing} className="w-full"><Camera className="mr-2 h-4 w-4"/>Capture</Button>
        }
        if (step === 'confirm_front' || step === 'confirm_back') {
            return (
                <div className="w-full flex justify-between">
                    <Button variant="outline" onClick={handleRetake} disabled={isProcessing}><RefreshCcw className="mr-2 h-4 w-4"/>Retake</Button>
                    <Button onClick={handleConfirm} disabled={isProcessing}><Check className="mr-2 h-4 w-4"/>Confirm</Button>
                </div>
            )
        }
        if (step === 'assign_customer') {
            return <Button onClick={handleSave} disabled={!selectedCustomer || isProcessing} className="w-full">
                {isProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4"/>}
                Save to {selectedCustomer?.name.split(' ')[0] || 'Customer'}
            </Button>
        }
    }


    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                {children}
            </DialogTrigger>
            <DialogContent className="max-w-xl w-full flex flex-col max-h-[90dvh]">
                <DialogHeader>
                    <DialogTitle>{getTitle()}</DialogTitle>
                </DialogHeader>
                <div className="py-4 flex-1 min-h-0 overflow-y-auto">
                    {renderContent()}
                </div>
                <DialogFooter className="mt-auto flex-shrink-0 border-t pt-4">
                    {renderFooter()}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
