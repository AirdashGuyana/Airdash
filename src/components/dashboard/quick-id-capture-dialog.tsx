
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
import { Loader2, Camera, RefreshCcw, Check, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { useAutoCapture } from '@/hooks/use-auto-capture';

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
    const [showFlash, setShowFlash] = useState(false);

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
                const videoWidth = video.videoWidth;
                const videoHeight = video.videoHeight;

                // Set canvas size to the full video stream resolution for maximum quality
                canvas.width = videoWidth;
                canvas.height = videoHeight;

                // Draw the full video frame onto the canvas (no cropping)
                context.drawImage(video, 0, 0, videoWidth, videoHeight);
                
                const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

                if (step === 'capture_front') {
                    setFrontImage(dataUrl);
                    setStep('confirm_front');
                } else if (step === 'capture_back') {
                    setBackImage(dataUrl);
                    setStep('confirm_back');
                }

                // Shutter screen flash effect
                setShowFlash(true);
                setTimeout(() => setShowFlash(false), 250);
            }
        }
    };

    const { autoCaptureEnabled, setAutoCaptureEnabled, isStable, progress, resetAutoCapture } = useAutoCapture({
        videoRef,
        active: isOpen && (step === 'capture_front' || step === 'capture_back') && hasCameraPermission === true,
        onCapture: handleCapture
    });
    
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

                    {/* Flash Overlay Effect */}
                    <div className={cn("absolute inset-0 bg-white transition-opacity duration-200 z-50 pointer-events-none", showFlash ? "opacity-100" : "opacity-0")} />

                     {/* Video is always rendered, but hidden until permission is granted */}
                    <video ref={videoRef} className={cn("w-full h-full object-cover", !hasCameraPermission && "invisible")} autoPlay playsInline muted />
                    
                    {/* Overlays for loading/error states */}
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
            return (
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
                  <Button onClick={handleCapture} disabled={!hasCameraPermission || isProcessing} className="w-full sm:w-auto">
                    <Camera className="mr-2 h-4 w-4" />
                    Capture Manually
                  </Button>
                </div>
            )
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
