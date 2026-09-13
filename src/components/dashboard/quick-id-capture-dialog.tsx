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
import { useState, useMemo, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, doc, updateDoc } from 'firebase/firestore';
import {
  Loader2,
  Camera,
  RefreshCcw,
  Check,
  Sparkles,
  Layers,
  ArrowRight,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { launchScanbotIdScanner } from '@/lib/scanbot';
import { cn } from '@/lib/utils';
import Image from 'next/image';

interface QuickIdCaptureDialogProps {
  children: React.ReactNode;
}

export function QuickIdCaptureDialog({ children }: QuickIdCaptureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<'scan' | 'assign'>('scan');
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  // Reset on open/close
  useEffect(() => {
    if (!isOpen) {
      setStep('scan');
      setFrontImage(null);
      setBackImage(null);
      setSelectedCustomer(null);
      setSearchTerm('');
      setIsProcessing(false);
      setIsScanning(false);
    }
  }, [isOpen]);

  // Customer search
  const customersQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'customers') : null), [firestore]);
  const { data: allCustomers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const filteredCustomers = useMemo(() => {
    if (!allCustomers) return [];
    if (!searchTerm) return allCustomers;
    return allCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.idNumber && c.idNumber.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [allCustomers, searchTerm]);

  // Launch Scanbot for front, back, or both
  const handleScan = async (mode: 'front' | 'back' | 'both') => {
    try {
      setIsScanning(true);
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

      if (!result) return;

      if (mode === 'front' && result.front) {
        setFrontImage(result.front);
        toast({ title: 'Front Scanned', description: 'Front of ID perspective-corrected.' });
      } else if (mode === 'back' && result.back) {
        setBackImage(result.back);
        toast({ title: 'Back Scanned', description: 'Back of ID perspective-corrected.' });
      } else if (mode === 'both') {
        if (result.front) setFrontImage(result.front);
        if (result.back) setBackImage(result.back);
        toast({ title: 'Scan Complete', description: 'Both sides captured and enhanced.' });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Scanner Error',
        description: err?.message || 'Failed to launch Scanbot scanner.',
      });
    } finally {
      setIsScanning(false);
    }
  };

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
        firestore,
        user,
        action: 'update',
        entityType: 'Customer',
        entityId: selectedCustomer.id,
        details: `Updated ID images for ${selectedCustomer.name} via Quick Capture (Scanbot SDK).`,
      });

      toast({ title: 'Success', description: `ID images for ${selectedCustomer.name} updated.` });
      setIsOpen(false);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Save Failed', description: (error as Error).message });
      setIsProcessing(false);
    }
  };

  const hasBoth = Boolean(frontImage && backImage);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="max-w-xl w-full gap-0 p-0 overflow-hidden rounded-2xl flex flex-col max-h-[90dvh]">
        <DialogHeader className="px-6 pt-5 pb-3 flex-shrink-0 border-b bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <div
                className={cn(
                  'h-2 w-8 rounded-full transition-colors',
                  step === 'scan' ? 'bg-primary' : 'bg-emerald-500'
                )}
              />
              <div
                className={cn(
                  'h-2 w-8 rounded-full transition-colors',
                  step === 'assign' ? 'bg-primary' : 'bg-muted'
                )}
              />
            </div>
            <DialogTitle className="text-sm font-semibold">
              {step === 'scan' ? 'Step 1 — Scan Customer ID' : 'Step 2 — Assign to Customer'}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs mt-1 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {step === 'scan'
              ? 'Scanbot Document Scanner SDK • Perspective Dewarping & Enhanced Scan'
              : 'Select which customer profile to link these ID scans to.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {step === 'scan' ? (
            <>
              {/* Dual ID Preview Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Front Slot */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium px-0.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className={cn('h-2 w-2 rounded-full', frontImage ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                      Front of ID
                    </span>
                    {frontImage && <span className="text-[11px] text-emerald-600 font-normal">Enhanced</span>}
                  </span>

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
                        <img src={frontImage} alt="Front of ID" className="w-full h-full object-cover rounded-lg" />
                        <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 hover:opacity-100">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 gap-1 text-xs font-medium"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleScan('front');
                            }}
                            disabled={isScanning}
                          >
                            <RefreshCcw className="h-3.5 w-3.5" />
                            Retake
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center p-4">
                        <div className="h-9 w-9 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mb-1.5">
                          <Camera className="h-4 w-4" />
                        </div>
                        <p className="text-xs font-medium">Scan Front</p>
                        <p className="text-[10px] text-muted-foreground">Auto-edge & dewarp</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Back Slot */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium px-0.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span className={cn('h-2 w-2 rounded-full', backImage ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                      Back of ID
                    </span>
                    {backImage && <span className="text-[11px] text-emerald-600 font-normal">Enhanced</span>}
                  </span>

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
                        <img src={backImage} alt="Back of ID" className="w-full h-full object-cover rounded-lg" />
                        <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 hover:opacity-100">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 gap-1 text-xs font-medium"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleScan('back');
                            }}
                            disabled={isScanning}
                          >
                            <RefreshCcw className="h-3.5 w-3.5" />
                            Retake
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center p-4">
                        <div className="h-9 w-9 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mb-1.5">
                          <Layers className="h-4 w-4" />
                        </div>
                        <p className="text-xs font-medium">Scan Back</p>
                        <p className="text-[10px] text-muted-foreground">Auto-edge & dewarp</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Fast Scan Both Button */}
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2 text-xs h-10 border-dashed hover:border-amber-500/50"
                onClick={() => handleScan('both')}
                disabled={isScanning}
              >
                {isScanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-amber-500" />
                )}
                Scan Both Sides in One Flow (Front, then Back)
              </Button>
            </>
          ) : (
            /* Assign Customer Step */
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {frontImage && (
                  <div className="relative aspect-[1.58] w-full rounded-lg overflow-hidden border">
                    <img src={frontImage} alt="Front of ID" className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-wider text-white bg-black/60 px-2 py-0.5 rounded-full">
                      Front
                    </span>
                  </div>
                )}
                {backImage && (
                  <div className="relative aspect-[1.58] w-full rounded-lg overflow-hidden border">
                    <img src={backImage} alt="Back of ID" className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-wider text-white bg-black/60 px-2 py-0.5 rounded-full">
                      Back
                    </span>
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
                    <div className="flex items-center justify-center p-6 text-muted-foreground text-xs">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Loading customers…
                    </div>
                  ) : filteredCustomers.length === 0 ? (
                    <p className="text-center text-xs text-muted-foreground p-6">No customers found.</p>
                  ) : (
                    filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCustomer(c)}
                        className={cn(
                          'w-full text-left px-4 py-2.5 transition-colors border-b last:border-b-0',
                          selectedCustomer?.id === c.id
                            ? 'bg-primary text-primary-foreground'
                            : 'hover:bg-muted'
                        )}
                      >
                        <p className="font-medium text-xs">{c.name}</p>
                        <p className="text-[11px] opacity-75">{c.idNumber || 'No ID on file'}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <DialogFooter className="px-6 py-4 border-t bg-muted/20 flex items-center justify-between gap-3">
          {step === 'scan' ? (
            <>
              <Button type="button" variant="ghost" onClick={() => setIsOpen(false)} className="text-xs">
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => setStep('assign')}
                disabled={!hasBoth || isScanning}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Continue to Customer Selection
                <ArrowRight className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => setStep('scan')} className="text-xs">
                Back to Scans
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={!selectedCustomer || isProcessing}
                className="gap-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white min-w-[140px]"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Save to {selectedCustomer?.name.split(' ')[0] || 'Customer'}
                  </>
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
