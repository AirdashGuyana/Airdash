'use client';

import { useMemo, useState } from 'react';
import { Customer, IdCropSettings, CompanyProfile } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';

export const DEFAULT_ID_CROP_SETTINGS: IdCropSettings = {
  x: 18, // 18% from left
  y: 48, // 48% from top
  size: 28, // 28% of ID width
};

const getInitials = (name: string = '') => {
  const parts = name.trim().split(' ').filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

interface CustomerAvatarProps {
  customer?: {
    name?: string;
    idImageUrlFront?: string;
    idType?: string;
  } | Customer | null;
  cropSettings?: IdCropSettings;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | number;
  className?: string;
  imageClassName?: string;
  showBorder?: boolean;
}

const SIZE_MAP = {
  xs: 28,
  sm: 36,
  md: 48,
  lg: 64,
  xl: 96,
  '2xl': 128,
};

export function CustomerAvatar({
  customer,
  cropSettings: propCropSettings,
  size = 'md',
  className,
  imageClassName,
  showBorder = true,
}: CustomerAvatarProps) {
  const [hasError, setHasError] = useState(false);
  const firestore = useFirestore();

  // If crop settings not provided via props, load from company_profile
  const companyProfileRef = useMemoFirebase(
    () => (firestore && !propCropSettings ? doc(firestore, 'company_profile', 'main') : null),
    [firestore, propCropSettings]
  );
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const crop = propCropSettings || companyProfile?.idCropSettings || DEFAULT_ID_CROP_SETTINGS;

  const pixelSize = typeof size === 'number' ? size : SIZE_MAP[size] || 48;
  const initials = getInitials(customer?.name || '');
  const idImageUrl = customer?.idImageUrlFront;

  // Calculate zoom scale and translation
  const scale = 100 / Math.max(crop.size || 28, 5);
  const posX = crop.x ?? 18;
  const posY = crop.y ?? 48;

  if (!idImageUrl || hasError) {
    return (
      <div
        className={cn(
          'rounded-full overflow-hidden shrink-0 flex items-center justify-center font-extrabold select-none transition-all',
          'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
          showBorder && 'border border-emerald-500/20',
          className
        )}
        style={{
          width: pixelSize,
          height: pixelSize,
          fontSize: Math.max(Math.round(pixelSize * 0.38), 10),
        }}
        title={customer?.name}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative rounded-full overflow-hidden shrink-0 select-none bg-zinc-900',
        showBorder && 'border-2 border-emerald-500/30 shadow-sm',
        className
      )}
      style={{
        width: pixelSize,
        height: pixelSize,
      }}
      title={customer?.name}
    >
      <img
        src={idImageUrl}
        alt={customer?.name || 'Customer ID avatar'}
        className={cn('absolute max-w-none pointer-events-none select-none transition-transform duration-75', imageClassName)}
        style={{
          width: `${pixelSize}px`,
          height: 'auto',
          left: '50%',
          top: '50%',
          transformOrigin: '0 0',
          transform: `scale(${scale}) translate(-${posX}%, -${posY}%)`,
        }}
        onError={() => setHasError(true)}
      />
    </div>
  );
}
