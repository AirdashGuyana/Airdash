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
import { Trash2, Check, PenTool } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface SignatureCaptureDialogProps {
  onSave: (signatureDataUrl: string) => void;
  children: React.ReactNode;
}

export function SignatureCaptureDialog({ onSave, children }: SignatureCaptureDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isEmpty, setIsEmpty] = useState(true);
  const [isDrawing, setIsDrawing] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastCoordsRef = useRef<{ x: number; y: number } | null>(null);

  // Initialize canvas with DPI scaling
  useEffect(() => {
    if (!isOpen) return;

    // Small delay to ensure the DOM has updated and bounding rect is accurate
    const timer = setTimeout(() => {
      initCanvas();
    }, 100);

    return () => clearTimeout(timer);
  }, [isOpen]);

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    ctx.scale(dpr, dpr);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    setIsEmpty(true);
  };

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const coords = getPointerCoords(e, canvas);
    lastCoordsRef.current = coords;
    setIsDrawing(true);
    setIsEmpty(false);

    // Draw a single dot
    ctx.beginPath();
    ctx.arc(coords.x, coords.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getPointerCoords(e, canvas);
    const lastCoords = lastCoordsRef.current;

    if (lastCoords) {
      ctx.beginPath();
      ctx.moveTo(lastCoords.x, lastCoords.y);
      ctx.lineTo(coords.x, coords.y);
      ctx.stroke();
    }
    lastCoordsRef.current = coords;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.releasePointerCapture(e.pointerId);
    setIsDrawing(false);
    lastCoordsRef.current = null;
  };

  const handleClear = () => {
    initCanvas();
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || isEmpty) return;

    // Export base64 signature image
    const dataUrl = canvas.toDataURL('image/png');
    onSave(dataUrl);
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="max-w-md w-full">
        <DialogHeader>
          <DialogTitle>Capture Digital Signature</DialogTitle>
          <DialogDescription>
            Use a stylus, finger, or mouse to sign in the box below.
          </DialogDescription>
        </DialogHeader>

        <div className="relative w-full overflow-hidden rounded-lg border bg-muted/20 flex flex-col items-center justify-center p-4">
          <canvas
            ref={canvasRef}
            className="w-full h-40 bg-white border border-dashed rounded touch-none cursor-crosshair relative z-10"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          
          {isEmpty && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground/60 pointer-events-none gap-1.5">
              <PenTool className="h-5 w-5 animate-bounce" />
              <span className="text-xs font-medium">Sign Here</span>
            </div>
          )}

          {/* Guide signing line */}
          <div className="w-full px-6 absolute bottom-6 left-0 right-0 pointer-events-none border-b border-gray-300 opacity-60"></div>
        </div>

        <DialogFooter className="flex sm:justify-between w-full gap-2">
          <Button type="button" variant="outline" onClick={handleClear}>
            <Trash2 className="mr-2 h-4 w-4" />
            Clear
          </Button>
          <Button type="button" onClick={handleSave} disabled={isEmpty} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <Check className="mr-2 h-4 w-4" />
            Save Signature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
