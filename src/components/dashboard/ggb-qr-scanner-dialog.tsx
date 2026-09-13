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
import { Loader2, AlertTriangle, Check, X, QrCode, Upload, Camera, CheckCircle2 } from 'lucide-react';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { BrowserQRCodeReader, BrowserCodeReader, IScannerControls } from '@zxing/browser';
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
  const [scanStatus, setScanStatus] = useState<string>('Align receipt QR within frame');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | undefined>(undefined);
  const [recentlyScannedName, setRecentlyScannedName] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserQRCodeReader | null>(null);
  const isScanningActiveRef = useRef(false);
  const isPausedRef = useRef(false);
  const isProcessingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  const handleScannedCode = useCallback(
    async (rawText: string) => {
      if (isPausedRef.current || isProcessingRef.current) return;
      if (!firestore || !user) return;

      isPausedRef.current = true;
      setIsPaused(true);

      // Extract transaction ID from receipt URL or raw ID
      let transactionId = rawText.trim();
      if (transactionId.includes('/verify/receipt/')) {
        const parts = transactionId.split('/verify/receipt/');
        transactionId = parts[parts.length - 1].split('?')[0].split('/')[0].trim();
      }

      if (!transactionId) {
        resumeScanning('Invalid QR code format');
        return;
      }

      setIsProcessing(true);
      isProcessingRef.current = true;
      setScanStatus(`Verifying receipt ID: ${transactionId.slice(0, 8)}...`);

      try {
        const txRef = doc(firestore, 'transactions', transactionId);
        const txSnap = await getDoc(txRef);

        if (!txSnap.exists()) {
          toast({
            variant: 'destructive',
            title: 'Receipt Not Found',
            description: `Transaction ID "${transactionId}" does not exist in the database.`,
          });
          resumeScanning('Receipt not found in database');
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

        if (transactionIds.includes(transactionId)) {
          toast({
            title: 'Already Queued',
            description: `Transaction for ${customerName} is already in the GGB Draft Queue.`,
          });
          resumeScanning('Already in GGB queue');
          return;
        }

        transactionIds.push(transactionId);

        await setDoc(
          draftRef,
          {
            transactionIds,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        setScannedTxs((prev) => [{ id: transactionId, customerName, amountDwt }, ...prev]);
        setRecentlyScannedName(`${customerName} (${amountDwt.toFixed(2)} dwt)`);

        logActivity({
          firestore,
          user,
          action: 'update',
          entityType: 'Transaction',
          entityId: transactionId,
          details: `Injected transaction ${transactionId} (${customerName}) into GGB draft queue via QR scanner.`,
        });

        toast({
          title: 'Added to GGB Queue',
          description: `Added ${customerName} (${amountDwt.toFixed(2)} dwt) to queue.`,
        });

        resumeScanning(`Added: ${customerName}`);
      } catch (err) {
        console.error('Scan processing error:', err);
        toast({
          variant: 'destructive',
          title: 'Processing failed',
          description: 'Failed to update GGB draft queue.',
        });
        resumeScanning('Error saving to queue');
      }
    },
    [firestore, user, toast]
  );

  const resumeScanning = (msg: string) => {
    setIsProcessing(false);
    isProcessingRef.current = false;
    setScanStatus(msg);
    setTimeout(() => {
      setRecentlyScannedName(null);
      setIsPaused(false);
      isPausedRef.current = false;
      setScanStatus('Align receipt QR within frame');
    }, 1600);
  };

  const stopScanning = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch (err) {
        console.warn('Error stopping scanner controls:', err);
      }
      controlsRef.current = null;
    }

    if (videoRef.current) {
      const video = videoRef.current;
      if (video.srcObject) {
        try {
          const stream = video.srcObject as MediaStream;
          stream.getTracks().forEach((track) => track.stop());
        } catch (err) {
          // ignore cleanup errors
        }
        video.srcObject = null;
      }
    }

    isScanningActiveRef.current = false;
  }, []);

  const startScanning = useCallback(
    async (deviceId?: string) => {
      stopScanning();

      if (!videoRef.current) return;

      try {
        if (!readerRef.current) {
          readerRef.current = new BrowserQRCodeReader();
        }

        const reader = readerRef.current;
        const videoElement = videoRef.current;

        // Start dedicated QR decoding directly on the React-managed video element
        const controls = await reader.decodeFromVideoDevice(
          deviceId,
          videoElement,
          (result, error) => {
            if (result) {
              handleScannedCode(result.getText());
            }
          }
        );

        controlsRef.current = controls;
        isScanningActiveRef.current = true;
        setHasCameraPermission(true);

        // Fetch available camera input devices
        try {
          const devices = await BrowserCodeReader.listVideoInputDevices();
          if (devices && devices.length > 0) {
            setCameras(devices);
          }
        } catch (err) {
          // Device listing non-fatal
        }
      } catch (err: any) {
        if (err.name === 'AbortError') {
          // Normal interruption if dialog was closed while starting
          return;
        }
        console.error('Failed to start camera scanner:', err);
        setHasCameraPermission(false);
        isScanningActiveRef.current = false;
      }
    },
    [handleScannedCode, stopScanning]
  );

  // Switch camera device
  const handleCameraChange = async (newDeviceId: string) => {
    setSelectedCameraId(newDeviceId);
    await startScanning(newDeviceId);
  };

  // Image file scan fallback
  const handleFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setScanStatus('Reading image file...');
      const objectUrl = URL.createObjectURL(file);

      if (!readerRef.current) {
        readerRef.current = new BrowserQRCodeReader();
      }

      try {
        const result = await readerRef.current.decodeFromImageUrl(objectUrl);
        if (result) {
          handleScannedCode(result.getText());
        }
      } catch (err) {
        toast({
          variant: 'destructive',
          title: 'No QR Code Detected',
          description: 'No valid receipt QR code was found in the selected image.',
        });
        resumeScanning('No QR found in image');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'File Error',
        description: 'Failed to process image file.',
      });
      resumeScanning('File reading error');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      setHasCameraPermission(null);
      setScannedTxs([]);
      setIsProcessing(false);
      setIsPaused(false);
      setRecentlyScannedName(null);
      setScanStatus('Align receipt QR within frame');

      const timer = setTimeout(() => {
        startScanning(selectedCameraId);
      }, 100);

      return () => {
        clearTimeout(timer);
        stopScanning();
      };
    } else {
      stopScanning();
    }
  }, [isOpen, startScanning, stopScanning, selectedCameraId]);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-md w-full flex flex-col max-h-[92dvh] p-5 gap-3">
        <DialogHeader className="gap-1">
          <DialogTitle className="flex items-center justify-between text-base">
            <span className="flex items-center gap-2 font-bold">
              <QrCode className="h-5 w-5 text-amber-500" />
              Receipt QR Scanner
            </span>
            <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground border">
              ZXing QR Engine
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Scan printed receipt QR code to instantly queue the transaction into GGB Injector.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto">
          {/* Camera Viewport Container */}
          <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 flex items-center justify-center border border-border shadow-md">
            {/* Native Video Feed */}
            <video
              ref={videoRef}
              className={cn(
                'w-full h-full object-cover transition-opacity duration-200',
                hasCameraPermission ? 'opacity-100' : 'opacity-0'
              )}
              playsInline
              muted
              autoPlay
            />

            {/* Viewfinder Target Framing */}
            {hasCameraPermission && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
                <div
                  className={cn(
                    'w-[65%] aspect-square rounded-2xl relative transition-all duration-300',
                    isPaused
                      ? 'border-2 border-emerald-500 bg-emerald-500/10'
                      : 'border-2 border-white/60'
                  )}
                >
                  {/* Real Corner Brackets */}
                  <div className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-2 border-l-2 border-white rounded-tl-md" />
                  <div className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-2 border-r-2 border-white rounded-tr-md" />
                  <div className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-2 border-l-2 border-white rounded-bl-md" />
                  <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-2 border-r-2 border-white rounded-br-md" />

                  {/* Scanned Confirmation Tag */}
                  {recentlyScannedName && (
                    <div className="absolute inset-x-2 bottom-2 bg-black/80 backdrop-blur-md rounded-lg p-2 flex items-center justify-center gap-1.5 text-center shadow-lg border border-emerald-500/40">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-white truncate">
                        {recentlyScannedName}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Camera Loading State */}
            {hasCameraPermission === null && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 text-white gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
                <p className="text-xs text-zinc-400">Opening camera...</p>
              </div>
            )}

            {/* Camera Blocked / Error State */}
            {hasCameraPermission === false && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 text-center p-6 gap-2">
                <AlertTriangle className="h-9 w-9 text-rose-500" />
                <p className="text-sm font-bold text-white">Camera Access Denied</p>
                <p className="text-xs text-zinc-400 max-w-xs">
                  Please allow camera access in browser permissions, or select a photo of the receipt below.
                </p>
                <Button size="sm" variant="secondary" onClick={() => startScanning(selectedCameraId)} className="mt-2 text-xs">
                  Retry Camera
                </Button>
              </div>
            )}
          </div>

          {/* Camera Selection & Status Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-muted/60 border text-xs">
            <div className="flex items-center gap-2 truncate">
              {isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500 shrink-0" />
              ) : isPaused ? (
                <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Camera className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              )}
              <span className="font-medium text-foreground truncate">{scanStatus}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {cameras.length > 1 && (
                <select
                  value={selectedCameraId || ''}
                  onChange={(e) => handleCameraChange(e.target.value)}
                  className="bg-background border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {cameras.map((c) => (
                    <option key={c.deviceId} value={c.deviceId}>
                      {c.label || `Camera ${c.deviceId.slice(0, 5)}`}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileScan}
                accept="image/*"
                className="hidden"
                id="receipt-file-input"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2.5"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3 w-3 mr-1" />
                Upload Photo
              </Button>
            </div>
          </div>

          {/* Scanned Receipts in This Session */}
          {scannedTxs.length > 0 && (
            <div className="flex flex-col gap-1.5 min-h-0">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Scanned in this session ({scannedTxs.length})
                </p>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Added to GGB Draft
                </span>
              </div>
              <div className="border rounded-lg divide-y overflow-y-auto max-h-32 bg-background">
                {scannedTxs.map((tx) => (
                  <div key={tx.id} className="p-2 flex items-center justify-between text-xs hover:bg-muted/30">
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-foreground truncate">{tx.customerName}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">ID: {tx.id}</p>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-1.5">
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded text-[11px]">
                        {tx.amountDwt.toFixed(2)} dwt
                      </span>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2 border-t">
          <Button variant="outline" onClick={() => setIsOpen(false)} className="w-full text-xs">
            <X className="mr-2 h-4 w-4" />
            Done Scanning
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
