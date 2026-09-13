'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, collection, query } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { CompanyProfile, Customer, IdCropSettings } from '@/lib/types';
import { CustomerAvatar, DEFAULT_ID_CROP_SETTINGS } from '@/components/customers/customer-avatar';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Loader2, Save, RotateCcw, Move, Sparkles, User, Image as ImageIcon } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function IdCropSettingsCard() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  const companyProfileRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'company_profile', 'main') : null),
    [firestore]
  );
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  // Query customers with ID images to use as real samples
  const customersQuery = useMemoFirebase(
    () => (firestore ? query(collection(firestore, 'customers')) : null),
    [firestore]
  );
  const { data: customers } = useCollection<Customer>(customersQuery);

  const customersWithId = (customers || []).filter((c) => Boolean(c.idImageUrlFront));

  const [crop, setCrop] = useState<IdCropSettings>(DEFAULT_ID_CROP_SETTINGS);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  // Initialize from saved company profile
  useEffect(() => {
    if (companyProfile?.idCropSettings) {
      setCrop(companyProfile.idCropSettings);
    }
  }, [companyProfile]);

  // Set default sample customer if available
  useEffect(() => {
    if (customersWithId.length > 0 && !selectedCustomerId) {
      setSelectedCustomerId(customersWithId[0].id);
    }
  }, [customersWithId, selectedCustomerId]);

  const activeCustomer = customersWithId.find((c) => c.id === selectedCustomerId) || customersWithId[0] || null;
  const sampleImageUrl = activeCustomer?.idImageUrlFront || companyProfile?.idCropSettings?.sampleIdUrl || '';

  // Drag interaction handler
  const handlePointerMove = useCallback(
    (clientX: number, clientY: number) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const rawX = ((clientX - rect.left) / rect.width) * 100;
      const rawY = ((clientY - rect.top) / rect.height) * 100;

      const clampedX = Math.min(Math.max(rawX, 0), 100);
      const clampedY = Math.min(Math.max(rawY, 0), 100);

      setCrop((prev) => ({
        ...prev,
        x: Math.round(clampedX * 10) / 10,
        y: Math.round(clampedY * 10) / 10,
      }));
    },
    []
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    handlePointerMove(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      setIsDragging(true);
      handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        handlePointerMove(e.clientX, e.clientY);
      }
    };
    const onMouseUp = () => setIsDragging(false);

    const onTouchMove = (e: TouchEvent) => {
      if (isDragging && e.touches.length > 0) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onTouchEnd = () => setIsDragging(false);

    if (isDragging) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      window.addEventListener('touchmove', onTouchMove);
      window.addEventListener('touchend', onTouchEnd);
    }

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [isDragging, handlePointerMove]);

  const handleSave = async () => {
    if (!companyProfileRef || !firestore || !user) return;
    setIsSaving(true);
    try {
      await updateDoc(companyProfileRef, {
        idCropSettings: crop,
      });

      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'User',
        entityId: 'id_crop_settings',
        details: `Updated ID avatar crop: X=${crop.x}%, Y=${crop.y}%, Size=${crop.size}%`,
      });

      toast({
        title: 'Crop Settings Saved',
        description: 'Customer avatars across the application are now updated.',
      });
    } catch (err) {
      console.error('Failed to save crop settings:', err);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to save crop settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setCrop(DEFAULT_ID_CROP_SETTINGS);
    toast({
      title: 'Reset to Default',
      description: 'Reset position to standard Guyana National ID layout.',
    });
  };

  return (
    <Card className="border-border/60 shadow-md">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5 text-amber-500" />
              Customer ID Avatar Calibration
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Position the circular target over the portrait photo on the ID card. This crop position will be automatically applied to extract the avatar for all customers.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={handleReset} className="h-8 text-xs">
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Reset
            </Button>
            <Button size="sm" onClick={handleSave} disabled={isSaving} className="h-8 text-xs font-semibold">
              {isSaving ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
              Save Position
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Sample Customer Selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-muted/40 rounded-xl border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <User className="h-4 w-4 text-primary shrink-0" />
            <span className="font-medium text-foreground">Preview with Customer ID:</span>
          </div>

          {customersWithId.length > 0 ? (
            <Select value={selectedCustomerId} onValueChange={setSelectedCustomerId}>
              <SelectTrigger className="w-full sm:w-[280px] h-8 text-xs">
                <SelectValue placeholder="Select a customer ID to preview" />
              </SelectTrigger>
              <SelectContent>
                {customersWithId.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    {c.name} ({c.idType} - {c.idNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="text-xs text-muted-foreground italic">
              No customers with ID cards uploaded yet. You can still calibrate using the standard coordinates.
            </span>
          )}
        </div>

        {/* Main Workspace: Interactive Viewport + Live Avatars */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Interactive ID Card Viewport (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Move className="h-3.5 w-3.5 text-primary" />
                Click & drag the circle to position the face
              </span>
              <span className="font-mono text-[11px] bg-muted px-2 py-0.5 rounded">
                X: {crop.x}% | Y: {crop.y}% | Size: {crop.size}%
              </span>
            </div>

            <div
              ref={containerRef}
              onMouseDown={handleMouseDown}
              onTouchStart={handleTouchStart}
              className="relative w-full aspect-[1.586/1] bg-zinc-950 rounded-xl overflow-hidden border-2 border-border shadow-inner cursor-crosshair select-none flex items-center justify-center"
            >
              {sampleImageUrl ? (
                <img
                  src={sampleImageUrl}
                  alt="Customer ID sample"
                  className="w-full h-full object-contain pointer-events-none select-none"
                  draggable={false}
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-6 text-center text-zinc-500 gap-2">
                  <ImageIcon className="h-12 w-12 opacity-30" />
                  <p className="text-xs">No sample ID card image found.</p>
                  <p className="text-[11px] text-zinc-600">
                    Upload an ID for any customer or use the sliders below to calibrate.
                  </p>
                </div>
              )}

              {/* Darkened overlay outside the circle */}
              <div
                className="absolute inset-0 pointer-events-none bg-black/40 transition-colors"
                style={{
                  clipPath: `polygon(
                    0% 0%, 0% 100%, 100% 100%, 100% 0%, 0% 0%,
                    ${crop.x}% ${crop.y - crop.size / 2}%,
                    ${crop.x + crop.size / 2}% ${crop.y}%,
                    ${crop.x}% ${crop.y + crop.size / 2}%,
                    ${crop.x - crop.size / 2}% ${crop.y}%,
                    ${crop.x}% ${crop.y - crop.size / 2}%
                  )`,
                }}
              />

              {/* Draggable Circle Reticle */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none rounded-full border-2 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.5)] flex items-center justify-center"
                style={{
                  left: `${crop.x}%`,
                  top: `${crop.y}%`,
                  width: `${crop.size}%`,
                  paddingBottom: `${crop.size}%`,
                }}
              >
                {/* Center crosshair */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-2.5 h-0.5 bg-amber-400 opacity-80" />
                  <div className="h-2.5 w-0.5 bg-amber-400 opacity-80" />
                </div>
              </div>
            </div>

            {/* Precision Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-card border shadow-sm">
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <Label className="font-semibold text-muted-foreground">Horizontal (X)</Label>
                  <span className="font-mono text-xs font-bold text-primary">{crop.x}%</span>
                </div>
                <Slider
                  min={0}
                  max={100}
                  step={0.5}
                  value={[crop.x]}
                  onValueChange={([val]) => setCrop((prev) => ({ ...prev, x: val }))}
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <Label className="font-semibold text-muted-foreground">Vertical (Y)</Label>
                  <span className="font-mono text-xs font-bold text-primary">{crop.y}%</span>
                </div>
                <Slider
                  min={0}
                  max={100}
                  step={0.5}
                  value={[crop.y]}
                  onValueChange={([val]) => setCrop((prev) => ({ ...prev, y: val }))}
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <Label className="font-semibold text-muted-foreground">Crop Size / Zoom</Label>
                  <span className="font-mono text-xs font-bold text-primary">{crop.size}%</span>
                </div>
                <Slider
                  min={12}
                  max={55}
                  step={0.5}
                  value={[crop.size]}
                  onValueChange={([val]) => setCrop((prev) => ({ ...prev, size: val }))}
                />
              </div>
            </div>
          </div>

          {/* Right Column: Live Multi-Size Preview (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-4 p-4 rounded-xl bg-muted/20 border">
            <div>
              <h4 className="text-sm font-bold text-foreground">Live Customer Avatars</h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time preview across all UI sizes
              </p>
            </div>

            <div className="flex flex-col gap-4">
              {/* Extra Large (96px) - Profile Page */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-background border">
                <CustomerAvatar
                  customer={activeCustomer}
                  cropSettings={crop}
                  size={96}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Profile View (96px)</span>
                  <p className="text-xs font-bold text-foreground truncate mt-0.5">
                    {activeCustomer?.name || 'Customer Name'}
                  </p>
                  <p className="text-[11px] font-mono text-muted-foreground">
                    {activeCustomer?.idNumber || 'No ID Number'}
                  </p>
                </div>
              </div>

              {/* Large (64px) - Header / Cards */}
              <div className="flex items-center gap-3 p-2.5 rounded-lg bg-background border">
                <CustomerAvatar
                  customer={activeCustomer}
                  cropSettings={crop}
                  size={64}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Detail Header (64px)</span>
                  <p className="text-xs font-bold text-foreground truncate mt-0.5">
                    {activeCustomer?.name || 'Customer Name'}
                  </p>
                </div>
              </div>

              {/* Medium (48px) - Customer Cards */}
              <div className="flex items-center gap-3 p-2.5 rounded-lg bg-background border">
                <CustomerAvatar
                  customer={activeCustomer}
                  cropSettings={crop}
                  size={48}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Customer List (48px)</span>
                  <p className="text-xs font-bold text-foreground truncate mt-0.5">
                    {activeCustomer?.name || 'Customer Name'}
                  </p>
                </div>
              </div>

              {/* Small (36px) - Data Tables & Dropdowns */}
              <div className="flex items-center gap-3 p-2.5 rounded-lg bg-background border">
                <CustomerAvatar
                  customer={activeCustomer}
                  cropSettings={crop}
                  size={36}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Table Rows (36px)</span>
                  <p className="text-xs font-semibold text-foreground truncate">
                    {activeCustomer?.name || 'Customer Name'}
                  </p>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground leading-relaxed border-t pt-3">
              💡 <strong>Tip:</strong> Once you align the circle over the face and click <strong>Save Position</strong>, all customers with an ID card on file will instantly display their face avatar.
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
