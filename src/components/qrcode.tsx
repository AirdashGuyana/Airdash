
'use client';
import { useEffect, useState, useRef } from 'react';
import QRCodeStyling, { Options } from 'qr-code-styling';

interface QRCodeProps {
    url: string;
    logoUrl?: string;
    size?: number;
}

const hslToHex = (h: number, s: number, l: number): string => {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

export function QRCode({ url, logoUrl, size = 128 }: QRCodeProps) {
    const [options, setOptions] = useState<Options | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const qrCode = useRef<QRCodeStyling | null>(null);


    useEffect(() => {
        if (typeof window !== 'undefined') {
            const primaryColorValue = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
            const [h, s, l] = primaryColorValue.split(' ').map(val => parseFloat(val));
            const hexColor = hslToHex(h, s, l);
            
            const newOptions: Options = {
                width: size,
                height: size,
                data: url,
                image: logoUrl,
                dotsOptions: {
                    color: hexColor,
                    type: 'rounded'
                },
                cornersSquareOptions: {
                    type: 'extra-rounded'
                },
                imageOptions: {
                    crossOrigin: 'anonymous',
                    margin: 4,
                    hideBackgroundDots: true,
                },
                 backgroundOptions: {
                    color: 'transparent'
                }
            };
            setOptions(newOptions);
            
            if (!qrCode.current) {
                qrCode.current = new QRCodeStyling(newOptions);
            } else {
                qrCode.current.update(newOptions);
            }
        }
    }, [url, logoUrl, size]);
    
    useEffect(() => {
        if (ref.current) {
            ref.current.innerHTML = '';
            if (qrCode.current) {
                 qrCode.current.append(ref.current);
            }
        }
    }, [options]);

    if (!options) {
        return <div style={{width: size, height: size}} className="bg-muted rounded-md animate-pulse" />;
    }

    return <div ref={ref} />;
}
