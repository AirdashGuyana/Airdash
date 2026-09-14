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
import {
  Camera,
  RefreshCcw,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Layers,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { launchScanbotIdScanner } from '@/lib/scanbot';
import { cn } from '@/lib/utils';
import Image from 'next/image';

interface IdCaptureDialogProps {
  onCaptureComplete: (images: { front: string; back: string }) => void;
  isUploading: boolean;
  children: React.ReactNode;
}

export function IdCaptureDialog({ onCaptureComplete, isUploading, children }: IdCaptureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { toast } = useToast();

  const resetState = () => {
    setFrontImage(null);
    setBackImage(null);
    setIsScanning(false);
    setErrorMessage(null);
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) {
      resetState();
    }
  };

  // Launch Scanbot for a single side ('front' or 'back') or 'both'
  const handleScan = async (mode: 'front' | 'back' | 'both') => {
    try {
      setIsScanning(true);
      setErrorMessage(null);

      const result = await launchScanbotIdScanner({
        mode,
        title:
          mode === 'front'
            ? 'Scan Front of ID'
            : mode === 'back'
            ? 'Scan Back of ID'
            : 'Scan ID Card (Front & Back)',
        guidanceText:
          mode === 'front'
            ? 'Align front of ID inside frame. Hold steady for auto-capture.'
            : mode === 'back'
            ? 'Align back of ID inside frame. Hold steady for auto-capture.'
            : 'Scan front first, then flip to back.',
      });

      if (!result) {
        // User closed or canceled scanner
        return;
      }

      if (mode === 'front' && result.front) {
        setFrontImage(result.front);
        toast({
          title: 'Front of ID Captured',
          description: 'Perspective corrected and enhanced successfully.',
        });
      } else if (mode === 'back' && result.back) {
        setBackImage(result.back);
        toast({
          title: 'Back of ID Captured',
          description: 'Perspective corrected and enhanced successfully.',
        });
      } else if (mode === 'both') {
        if (result.front) setFrontImage(result.front);
        if (result.back) setBackImage(result.back);
        if (result.front && result.back) {
          toast({
            title: 'ID Attached',
            description: 'Front and back scans captured and attached.',
          });
          onCaptureComplete({ front: result.front, back: result.back });
          setIsOpen(false);
          return;
        }
        toast({
          title: 'ID Scanning Complete',
          description: 'Front and back scans captured and enhanced.',
        });
      }
    } catch (err: any) {
      console.error('Scanbot Document Scanner Error:', err);
      const msg =
        err?.message?.includes('Permission') || err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow camera access in your browser settings.'
          : err?.message || 'Failed to launch document scanner.';
      setErrorMessage(msg);
      toast({
        variant: 'destructive',
        title: 'Scanner Error',
        description: msg,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleFinish = () => {
    if (!frontImage || !backImage) {
      toast({
        variant: 'destructive',
        title: 'Both Sides Required',
        description: 'Please scan both the front and back of the ID before saving.',
      });
      return;
    }

    onCaptureComplete({ front: frontImage, back: backImage });
    setIsOpen(false);
  };

  const hasBoth = Boolean(frontImage && backImage);

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="max-w-2xl w-full p-0 overflow-hidden rounded-2xl border bg-background shadow-2xl">
        {/* Header */}
        <DialogHeader className="px-6 pt-6 pb-4 border-b bg-muted/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold tracking-tight">
                  Scan Customer ID Document
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Document Scanner • Auto-capture & Perspective Dewarping
                </DialogDescription>
              </div>
            </div>

            {hasBoth && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Both Sides Scanned
              </span>
            )}
          </div>
        </DialogHeader>

        {/* Body content */}
        <div className="p-6 space-y-5">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Scanning Issue</AlertTitle>
              <AlertDescription className="text-xs">{errorMessage}</AlertDescription>
            </Alert>
          )}

          {/* Dual ID Cards Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Front Card Slot */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-medium px-0.5">
                <span className="flex items-center gap-1.5">
                  <span className={cn('h-2 w-2 rounded-full', frontImage ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                  Front of ID
                </span>
                {frontImage && (
                  <span className="text-[11px] text-emerald-600 font-normal">Enhanced Scan</span>
                )}
              </div>

              <div
                className={cn(
                  'relative aspect-[1.586] rounded-xl border-2 overflow-hidden flex flex-col items-center justify-center p-3 transition-all',
                  frontImage
                    ? 'border-emerald-500/40 bg-black/5 shadow-sm'
                    : 'border-dashed border-muted-foreground/25 bg-muted/20 hover:border-amber-500/40 hover:bg-muted/40 cursor-pointer'
                )}
                onClick={() => !frontImage && !isScanning && handleScan('front')}
              >
                {frontImage ? (
                  <>
                    <img
                      src={frontImage}
                      alt="Front of ID"
                      className="w-full h-full object-cover rounded-lg"
                    />
                    <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 hover:opacity-100">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 gap-1.5 text-xs font-medium shadow-md"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleScan('front');
                        }}
                        disabled={isScanning}
                      >
                        <RefreshCcw className="h-3.5 w-3.5" />
                        Retake Front
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-4">
                    <div className="h-10 w-10 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mb-2">
                      <Camera className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-medium text-foreground">Tap to Scan Front</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Edge-detection & perspective crop
                    </p>
                  </div>
                )}
              </div>

              {frontImage && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground self-center gap-1"
                  onClick={() => handleScan('front')}
                  disabled={isScanning}
                >
                  <RefreshCcw className="h-3 w-3" />
                  Retake Front Side
                </Button>
              )}
            </div>

            {/* Back Card Slot */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-medium px-0.5">
                <span className="flex items-center gap-1.5">
                  <span className={cn('h-2 w-2 rounded-full', backImage ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                  Back of ID
                </span>
                {backImage && (
                  <span className="text-[11px] text-emerald-600 font-normal">Enhanced Scan</span>
                )}
              </div>

              <div
                className={cn(
                  'relative aspect-[1.586] rounded-xl border-2 overflow-hidden flex flex-col items-center justify-center p-3 transition-all',
                  backImage
                    ? 'border-emerald-500/40 bg-black/5 shadow-sm'
                    : 'border-dashed border-muted-foreground/25 bg-muted/20 hover:border-amber-500/40 hover:bg-muted/40 cursor-pointer'
                )}
                onClick={() => !backImage && !isScanning && handleScan('back')}
              >
                {backImage ? (
                  <>
                    <img
                      src={backImage}
                      alt="Back of ID"
                      className="w-full h-full object-cover rounded-lg"
                    />
                    <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 hover:opacity-100">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 gap-1.5 text-xs font-medium shadow-md"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleScan('back');
                        }}
                        disabled={isScanning}
                      >
                        <RefreshCcw className="h-3.5 w-3.5" />
                        Retake Back
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-4">
                    <div className="h-10 w-10 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mb-2">
                      <Layers className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-medium text-foreground">Tap to Scan Back</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Edge-detection & perspective crop
                    </p>
                  </div>
                )}
              </div>

              {backImage && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground self-center gap-1"
                  onClick={() => handleScan('back')}
                  disabled={isScanning}
                >
                  <RefreshCcw className="h-3 w-3" />
                  Retake Back Side
                </Button>
              )}
            </div>
          </div>

          {/* Quick Guidance Card */}
          <div className="rounded-xl border bg-muted/30 p-3.5 flex items-start gap-3">
            <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
              <Camera className="h-4 w-4" />
            </div>
            <div className="text-xs space-y-1">
              <p className="font-medium text-foreground">Smart Auto-Capture & Dewarping</p>
              <p className="text-muted-foreground leading-relaxed">
                Hold the camera steadily above the card. The scanner detects edges, aligns the document, straightens perspective distortion, and applies enhanced document filters automatically.
              </p>
            </div>
          </div>
        </div>

        {/* Footer controls */}
        <DialogFooter className="px-6 py-4 border-t bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleScan('both')}
            disabled={isScanning}
            className="w-full sm:w-auto gap-2 text-xs"
          >
            {isScanning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-amber-500" />
            )}
            Scan Both Sides (Fast)
          </Button>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>

            <Button
              type="button"
              onClick={handleFinish}
              disabled={!hasBoth || isUploading || isScanning}
              className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white min-w-[140px]"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Use Scanned ID
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
