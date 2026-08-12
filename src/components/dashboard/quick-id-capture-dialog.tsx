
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
import { collection, doc, updateDoc } from 'firebase/firestore';
import { Loader2, Camera, RefreshCcw, Check, AlertTriangle, ChevronLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import Image from 'next/image';
import { cn } from '@/lib/utils';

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
    const streamRef = useRef<MediaStream | null>(null);

    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();

    // Reset on open/close
    useEffect(() => {
        if (!isOpen) {
            stopCamera();
            setStep('capture_front');
            setFrontImage(null);
            setBackImage(null);
            setSelectedCustomer(null);
            setSearchTerm('');
            setIsProcessing(false);
            setHasCameraPermission(null);
        } else {
            startCamera();
        }
    }, [isOpen]);

    const startCamera = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
            });
            streamRef.current = stream;
            setHasCameraPermission(true);
            if (videoRef.current) videoRef.current.srcObject = stream;
        } catch {
            setHasCameraPermission(false);
        }
    };

    const stopCamera = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
    };

    const reattachStream = () => {
        if (videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
    };

    // Customer search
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

    // Capture from video — crops to the 80%-wide 1.58-aspect ID overlay
    const handleCapture = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const vw = video.videoWidth, vh = video.videoHeight;
        const cw = video.clientWidth, ch = video.clientHeight;
        if (!vw || !cw) return;

        const scaleX = vw / cw, scaleY = vh / ch;
        const ow = cw * 0.80, oh = ow / 1.58;
        const ox = (cw - ow) / 2, oy = (ch - oh) / 2;

        canvas.width  = ow * scaleX;
        canvas.height = oh * scaleY;
        ctx.drawImage(video, ox * scaleX, oy * scaleY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

        if (step === 'capture_front') {
            setFrontImage(dataUrl);
            setStep('confirm_front');
        } else if (step === 'capture_back') {
            setBackImage(dataUrl);
            setStep('confirm_back');
        }

        setShowFlash(true);
        setTimeout(() => setShowFlash(false), 200);
    };

    const handleRetake = () => {
        if (step === 'confirm_front') { setFrontImage(null); setStep('capture_front'); }
        else if (step === 'confirm_back') { setBackImage(null); setStep('capture_back'); }
        reattachStream();
    };

    const handleConfirmFront = () => { setStep('capture_back'); reattachStream(); };
    const handleConfirmBack  = () => setStep('assign_customer');

    // Save images to selected customer
    const handleSave = async () => {
        if (!firestore || !user || !selectedCustomer || !frontImage || !backImage) {
            toast({ variant: 'destructive', title: 'Error', description: 'Missing required information.' });
            return;
        }

        setIsProcessing(true);

        const uploadImage = async (dataUrl: string, side: 'front' | 'back') => {
            const arrayBuffer = await (await fetch(dataUrl)).arrayBuffer();
            const blob = new Blob([arrayBuffer], { type: 'image/jpeg' });
            const formData = new FormData();
            formData.append('file', blob, 'captured-id.jpg');

            const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
            if (!response.ok) throw new Error(`Failed to upload ${side} image.`);
            const { publicUrl } = await response.json();
            return publicUrl;
        };

        try {
            const [frontUrl, backUrl] = await Promise.all([
                uploadImage(frontImage, 'front'),
                uploadImage(backImage, 'back'),
            ]);

            const customerRef = doc(firestore, 'customers', selectedCustomer.id);
            await updateDoc(customerRef, { idImageUrlFront: frontUrl, idImageUrlBack: backUrl });

            logActivity({
                firestore, user, action: 'update', entityType: 'Customer', entityId: selectedCustomer.id,
                details: `Updated ID images for ${selectedCustomer.name} via Quick Capture.`,
            });

            toast({ title: 'Success', description: `ID images for ${selectedCustomer.name} have been updated.` });
            setIsOpen(false);
        } catch (error) {
            toast({ variant: 'destructive', title: 'Save Failed', description: (error as Error).message });
            setIsProcessing(false);
        }
    };

    const isCaptureStep = step === 'capture_front' || step === 'capture_back';
    const isConfirmStep = step === 'confirm_front' || step === 'confirm_back';
    const displayedImage  = step === 'confirm_front' ? frontImage : (step === 'confirm_back' ? backImage : null);
    const stepLabel = step === 'capture_front' || step === 'confirm_front' ? 'Step 1 — Front of ID' : step === 'assign_customer' ? 'Step 3 — Assign Customer' : 'Step 2 — Back of ID';

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>{children}</DialogTrigger>

            <DialogContent className="max-w-xl w-full gap-0 p-0 overflow-hidden rounded-2xl flex flex-col max-h-[90dvh]">
                <DialogHeader className="px-6 pt-5 pb-3 flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                            <div className={cn('h-1.5 w-6 rounded-full transition-colors', (step === 'capture_front' || step === 'confirm_front') ? 'bg-primary' : 'bg-emerald-500')} />
                            <div className={cn('h-1.5 w-6 rounded-full transition-colors', (step === 'capture_back' || step === 'confirm_back') ? 'bg-primary' : step === 'assign_customer' ? 'bg-emerald-500' : 'bg-muted')} />
                            <div className={cn('h-1.5 w-6 rounded-full transition-colors', step === 'assign_customer' ? 'bg-primary' : 'bg-muted')} />
                        </div>
                        <DialogTitle className="text-sm font-semibold">{stepLabel}</DialogTitle>
                    </div>
                    <DialogDescription className="text-xs mt-1">
                        {isCaptureStep ? `Align the ${step === 'capture_front' ? 'front' : 'back'} of the ID in the frame and tap Capture.` : isConfirmStep ? 'Does the image look clear and readable?' : 'Search for the customer to assign these ID images to.'}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 min-h-0 overflow-y-auto">
                    {/* Camera / image view */}
                    {(isCaptureStep || isConfirmStep) && (
                        <div className="relative w-full aspect-[16/9] bg-black overflow-hidden">
                            <canvas ref={canvasRef} className="hidden" />

                            {/* Flash */}
                            <div className={cn('absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-150', showFlash ? 'opacity-100' : 'opacity-0')} />

                            {/* Live feed */}
                            <video
                                ref={videoRef}
                                autoPlay playsInline muted
                                className={cn('absolute inset-0 w-full h-full object-cover', (!hasCameraPermission || !isCaptureStep) && 'invisible')}
                            />

                            {/* Captured image */}
                            {displayedImage && (
                                <img src={displayedImage} alt="Captured ID" className="absolute inset-0 w-full h-full object-contain bg-black" />
                            )}

                            {/* Loading */}
                            {hasCameraPermission === null && isCaptureStep && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white gap-2">
                                    <Loader2 className="h-6 w-6 animate-spin" />
                                    <p className="text-xs">Starting camera…</p>
                                </div>
                            )}

                            {/* Permission denied */}
                            {hasCameraPermission === false && (
                                <div className="absolute inset-0 flex items-center justify-center p-6">
                                    <Alert variant="destructive">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>Please allow camera access and refresh.</AlertDescription>
                                    </Alert>
                                </div>
                            )}

                            {/* ID guide overlay */}
                            {hasCameraPermission && isCaptureStep && (
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <div className="absolute inset-0 bg-black/40" />
                                    <div className="relative w-[80%] aspect-[1.58] z-10">
                                        <div className="absolute inset-0 rounded-xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                                        <span className="absolute -top-1 -left-1 h-6 w-6 border-t-4 border-l-4 border-white rounded-tl-lg" />
                                        <span className="absolute -top-1 -right-1 h-6 w-6 border-t-4 border-r-4 border-white rounded-tr-lg" />
                                        <span className="absolute -bottom-1 -left-1 h-6 w-6 border-b-4 border-l-4 border-white rounded-bl-lg" />
                                        <span className="absolute -bottom-1 -right-1 h-6 w-6 border-b-4 border-r-4 border-white rounded-br-lg" />
                                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
                                            <span className="text-[10px] font-bold uppercase tracking-widest text-white/80 bg-black/30 px-2 py-0.5 rounded-full whitespace-nowrap">
                                                Align ID here
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Assign customer step */}
                    {step === 'assign_customer' && (
                        <div className="p-5 space-y-4">
                            {/* Preview both images */}
                            <div className="grid grid-cols-2 gap-3">
                                {frontImage && (
                                    <div className="relative aspect-[1.58] w-full rounded-lg overflow-hidden border">
                                        <Image src={frontImage} alt="Front of ID" fill className="object-cover" />
                                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-wider text-white bg-black/50 px-1.5 py-0.5 rounded-full">Front</span>
                                    </div>
                                )}
                                {backImage && (
                                    <div className="relative aspect-[1.58] w-full rounded-lg overflow-hidden border">
                                        <Image src={backImage} alt="Back of ID" fill className="object-cover" />
                                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-wider text-white bg-black/50 px-1.5 py-0.5 rounded-full">Back</span>
                                    </div>
                                )}
                            </div>

                            <Input
                                placeholder="Search by customer name or ID number…"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />

                            <div className="border rounded-xl overflow-hidden">
                                <div className="max-h-44 overflow-y-auto">
                                    {areCustomersLoading ? (
                                        <div className="flex items-center justify-center p-6 text-muted-foreground">
                                            <Loader2 className="h-4 w-4 animate-spin mr-2" />Loading…
                                        </div>
                                    ) : filteredCustomers.length === 0 ? (
                                        <p className="text-center text-sm text-muted-foreground p-6">No customers found.</p>
                                    ) : (
                                        filteredCustomers.map(c => (
                                            <button
                                                key={c.id}
                                                onClick={() => setSelectedCustomer(c)}
                                                className={cn('w-full text-left px-4 py-2.5 transition-colors', selectedCustomer?.id === c.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
                                            >
                                                <p className="font-medium text-sm">{c.name}</p>
                                                <p className="text-xs opacity-60">{c.idNumber}</p>
                                            </button>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <DialogFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
                    {isCaptureStep && (
                        <div className="flex w-full items-center justify-between gap-3">
                            {step === 'capture_back' && (
                                <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground"
                                    onClick={() => { setStep('confirm_front'); }}>
                                    <ChevronLeft className="h-4 w-4" />Redo Front
                                </Button>
                            )}
                            <Button onClick={handleCapture} disabled={!hasCameraPermission} className={cn('gap-2', step === 'capture_front' && 'ml-auto')}>
                                <Camera className="h-4 w-4" />
                                Capture {step === 'capture_front' ? 'Front' : 'Back'}
                            </Button>
                        </div>
                    )}

                    {isConfirmStep && (
                        <div className="flex w-full items-center justify-between gap-3">
                            <Button variant="outline" onClick={handleRetake} className="gap-2">
                                <RefreshCcw className="h-4 w-4" />Retake
                            </Button>
                            {step === 'confirm_front' ? (
                                <Button onClick={handleConfirmFront} className="gap-2">
                                    <Check className="h-4 w-4" />Looks Good — Scan Back
                                </Button>
                            ) : (
                                <Button onClick={handleConfirmBack} className="gap-2">
                                    <Check className="h-4 w-4" />Confirm Back
                                </Button>
                            )}
                        </div>
                    )}

                    {step === 'assign_customer' && (
                        <Button
                            onClick={handleSave}
                            disabled={!selectedCustomer || isProcessing}
                            className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                            {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            {isProcessing ? 'Saving…' : `Save to ${selectedCustomer?.name.split(' ')[0] || 'Customer'}`}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
