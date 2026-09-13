'use client';

import { QRCodeSVG } from 'qrcode.react';
import { cn } from '@/lib/utils';

interface QRCodeProps {
  url: string;
  logoUrl?: string;
  size?: number;
  className?: string;
  showBorder?: boolean;
}

export function QRCode({ url, size = 96, className, showBorder = false }: QRCodeProps) {
  if (!url) {
    return null;
  }

  return (
    <div
      className={cn(
        'inline-flex flex-col items-center justify-center bg-white p-1 rounded print:p-0 print:bg-white print:shadow-none break-inside-avoid print:visible',
        showBorder && 'border border-border print:border-black/20',
        className
      )}
      style={{ minWidth: size, minHeight: size }}
    >
      <QRCodeSVG
        value={url}
        size={size}
        level="M"
        bgColor="#ffffff"
        fgColor="#000000"
        marginSize={1}
      />
    </div>
  );
}
