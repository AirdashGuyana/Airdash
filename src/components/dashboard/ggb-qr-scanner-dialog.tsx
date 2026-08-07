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
import { useFirestore, useUser } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Loader2, AlertTriangle, Check, X, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import jsQR from 'jsqr';
import { logActivity } from '@/lib/activity-log';

interface GgbQrScannerDialogProps {
  children: React.ReactNode;
}

export function GgbQrScannerDialog({ children }: GgbQrScannerDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [scannedTxs, setScannedTxs] = useState<{ id: string; customerName: string; amountDwt: number }[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [scanStatus, setScanStatus] = useState<string>('Align QR Code to scan');
  const [showFlash, setShowFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const animationFrameId = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const isPausedRef = useRef(false);

  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    if (!isOpen) {
      setHasCameraPermission(null);
      setScannedTxs([]);
      setIsProcessing(false);
      setIsPaused(false);
      setScanStatus('Align QR Code to scan');
      setShowFlash(false);
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
        animationFrameId.current = null;
      }
    }
  }, [isOpen]);

  const playBeep = () => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);

      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch (e) {
      console.error('Audio beep failed:', e);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    let stream: MediaStream | null = null;
    const canvas = document.createElement('canvas');
    const width = 640;
    const height = 480;
    canvas.width = width;
    canvas.height = height;
    const canvasCtx = canvas.getContext('2d');

    const getCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        setHasCameraPermission(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error('Error starting video stream:', err);
        setHasCameraPermission(false);
      }
    };

    getCamera();

    const scanFrame = async () => {
      const video = videoRef.current;
      if (!video || video.paused || video.ended || video.videoWidth === 0) {
        animationFrameId.current = requestAnimationFrame(scanFrame);
        return;
      }

      if (!isPausedRef.current && canvasCtx) {
        canvasCtx.drawImage(video, 0, 0, width, height);
        const imgData = canvasCtx.getImageData(0, 0, width, height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'dontInvert',
        });

        if (code && code.data) {
          setIsPaused(true);
          playBeep();
          
          let transactionId = '';
          if (code.data.includes('/verify/receipt/')) {
            const parts = code.data.split('/verify/receipt/');
            transactionId = parts[parts.length - 1];
          } else {
            transactionId = code.data.trim();
          }

          setScanStatus(`Found code. Processing...`);
          setShowFlash(true);
          setTimeout(() => setShowFlash(false), 200);

          handleScannedTransaction(transactionId);
        }
      }

      animationFrameId.current = requestAnimationFrame(scanFrame);
    };

    animationFrameId.current = requestAnimationFrame(scanFrame);

    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [isOpen]);

  const handleScannedTransaction = async (txId: string) => {
    if (!firestore || !user) return;
    setIsProcessing(true);

    try {
      const txRef = doc(firestore, 'transactions', txId);
      const txSnap = await getDoc(txRef);

      if (!txSnap.exists()) {
        toast({
          variant: 'destructive',
          title: 'Scanned Code Invalid',
          description: `Transaction ID ${txId} does not exist in the database.`,
        });
        resumeScanning('Invalid Transaction Code');
        return;
      }

      const txData = txSnap.data();
      const customerName = txData.customerName || 'Unknown Customer';
      const amountDwt = Number(txData.amountDwt || 0);

      const draftRef = doc(firestore, 'queues', 'ggb_draft');
      const draftSnap = await getDoc(draftRef);
      let transactionIds: string[] = [];

      if (draftSnap.exists()) {
        transactionIds = draftSnap.data().transactionIds || [];
      }

      if (transactionIds.includes(txId)) {
        toast({
          title: 'Already Queued',
          description: `Transaction is already in the GGB Injector queue.`,
        });
        resumeScanning('Already in queue');
        return;
      }

      transactionIds.push(txId);

      await setDoc(
        draftRef,
        {
          transactionIds,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setScannedTxs((prev) => [{ id: txId, customerName, amountDwt }, ...prev]);

      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Transaction',
        entityId: txId,
        details: `Injected transaction ${txId} (${customerName}) into GGB draft queue via QR scanner.`,
      });

      toast({
        title: 'Added to GGB queue',
        description: `Successfully added transaction for ${customerName} (${amountDwt} dwt).`,
      });

      resumeScanning(`Scanned: ${customerName}`);
    } catch (err) {
      console.error('Scan processing error:', err);
      toast({
        variant: 'destructive',
        title: 'Processing failed',
        description: 'Failed to update GGB draft queue.',
      });
      resumeScanning('Error processing code');
    }
  };

  const resumeScanning = (msg: string) => {
    setIsProcessing(false);
    setScanStatus(msg);
    setTimeout(() => {
      setIsPaused(false);
      setScanStatus('Align QR Code to scan');
    }, 1500);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-md w-full flex flex-col max-h-[90dvh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-cyan-500" />
            Receipt QR Scanner
          </DialogTitle>
          <DialogDescription>
            Hold the receipt's QR code up to the camera to instantly inject the transaction into the GGB Draft Queue.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 flex-1 flex flex-col gap-4 overflow-y-auto min-h-0">
          <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-border">
            <video ref={videoRef} className={cn('w-full h-full object-cover', !hasCameraPermission && 'invisible')} autoPlay playsInline muted />

            <div className={cn("absolute inset-0 bg-white transition-opacity duration-200 z-50 pointer-events-none", showFlash ? "opacity-100" : "opacity-0")} />

            {hasCameraPermission && !isPaused && (
              <div className="absolute inset-x-0 h-0.5 bg-cyan-400 opacity-80 shadow-[0_0_12px_#22d3ee] pointer-events-none animate-scannerLine" />
            )}

            {hasCameraPermission && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-6">
                <div className={cn(
                  "w-[65%] aspect-square border-4 border-dashed rounded-xl transition-all duration-300",
                  isPaused ? "border-emerald-400 scale-105 shadow-[0_0_20px_#34d399]" : "border-white/50"
                )}>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className={cn(
                      "px-2.5 py-1 rounded-full text-[9px] font-extrabold uppercase tracking-widest text-white shadow-md transition-all duration-300",
                      isPaused ? "bg-emerald-600" : "bg-black/40"
                    )}>
                      {isPaused ? 'Scanned' : 'Scanning'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {hasCameraPermission === null && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
                <p className="text-xs text-zinc-400">Opening camera feed...</p>
              </div>
            )}
            {hasCameraPermission === false && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-center p-6 gap-2">
                <AlertTriangle className="h-10 w-10 text-rose-500" />
                <p className="text-sm font-bold text-white">Camera Access Blocked</p>
                <p className="text-xs text-zinc-400">
                  Please enable camera permission in your browser to scan QR codes.
                </p>
              </div>
            )}
          </div>

          <div className="text-center font-mono text-xs font-semibold py-2 px-4 rounded-lg bg-muted text-muted-foreground">
            {scanStatus}
          </div>

          {scannedTxs.length > 0 && (
            <div className="flex flex-col gap-2 min-h-0">
              <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">Scanned This Session</p>
              <div className="border rounded-xl divide-y overflow-y-auto max-h-36 bg-background">
                {scannedTxs.map((tx) => (
                  <div key={tx.id} className="p-2.5 flex items-center justify-between text-xs hover:bg-muted/30">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{tx.customerName}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">ID: {tx.id}</p>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                        {tx.amountDwt.toFixed(2)} dwt
                      </span>
                      <Check className="h-4 w-4 text-emerald-500" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={() => setIsOpen(false)} className="w-full">
            <X className="mr-2 h-4 w-4" />
            Close Scanner
          </Button>
        </DialogFooter>

        <style dangerouslySetInnerHTML={{__html: `
          @keyframes scannerLine {
            0% { top: 0%; }
            50% { top: 100%; }
            100% { top: 0%; }
          }
          .animate-scannerLine {
            position: absolute;
            animation: scannerLine 2.5s infinite linear;
          }
        `}} />
      </DialogContent>
    </Dialog>
  );
}
