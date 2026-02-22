import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const generateColorFromString = (str: string) => {
    if (!str) return 'bg-gray-200 text-gray-800';
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
        'bg-red-200 text-red-800 dark:bg-red-800 dark:text-red-200', 
        'bg-green-200 text-green-800 dark:bg-green-800 dark:text-green-200', 
        'bg-blue-200 text-blue-800 dark:bg-blue-800 dark:text-blue-200', 
        'bg-yellow-200 text-yellow-800 dark:bg-yellow-800 dark:text-yellow-200', 
        'bg-purple-200 text-purple-800 dark:bg-purple-800 dark:text-purple-200',
        'bg-pink-200 text-pink-800 dark:bg-pink-800 dark:text-pink-200',
        'bg-indigo-200 text-indigo-800 dark:bg-indigo-800 dark:text-indigo-200',
        'bg-teal-200 text-teal-800 dark:bg-teal-800 dark:text-teal-200',
    ];
    return colors[Math.abs(hash) % colors.length];
};

export const generateLightBgColorFromString = (str: string): string => {
    if (!str) return 'bg-gray-100 dark:bg-gray-800/50';
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
        hash = hash & hash; // Convert to 32bit integer
    }
    const colors = [
        'bg-red-50 dark:bg-red-900/40',
        'bg-green-50 dark:bg-green-900/40',
        'bg-blue-50 dark:bg-blue-900/40',
        'bg-yellow-50 dark:bg-yellow-900/40',
        'bg-purple-50 dark:bg-purple-900/40',
        'bg-pink-50 dark:bg-pink-900/40',
        'bg-indigo-50 dark:bg-indigo-900/40',
        'bg-teal-50 dark:bg-teal-900/40',
        'bg-sky-50 dark:bg-sky-900/40',
        'bg-lime-50 dark:bg-lime-900/40',
        'bg-rose-50 dark:bg-rose-900/40',
        'bg-cyan-50 dark:bg-cyan-900/40',
        'bg-orange-50 dark:bg-orange-900/40',
        'bg-amber-50 dark:bg-amber-900/40',
        'bg-emerald-50 dark:bg-emerald-900/40',
        'bg-violet-50 dark:bg-violet-900/40',
    ];
    return colors[Math.abs(hash) % colors.length];
};

export function hexToHslString(hex?: string): string | undefined {
  if (!hex) return undefined;

  let r = 0, g = 0, b = 0;
  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  } else if (hex.length === 7) {
    r = parseInt(hex.substring(1, 3), 16);
    g = parseInt(hex.substring(3, 5), 16);
    b = parseInt(hex.substring(5, 7), 16);
  }

  r /= 255;
  g /= 255;
  b /= 255;

  const cmin = Math.min(r, g, b);
  const cmax = Math.max(r, g, b);
  const delta = cmax - cmin;
  let h = 0;
  let s = 0;
  let l = 0;

  if (delta === 0) h = 0;
  else if (cmax === r) h = ((g - b) / delta) % 6;
  else if (cmax === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;

  h = Math.round(h * 60);
  if (h < 0) h += 360;

  l = (cmax + cmin) / 2;
  s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  s = +(s * 100).toFixed(1);
  l = +(l * 100).toFixed(1);

  return `${h} ${s}% ${l}%`;
}


export function hslStringToHex(hslString?: string): string {
    if (!hslString) return '#000000';
    const hslParts = hslString.match(/(\d+(\.\d+)?)/g);
    if (!hslParts || hslParts.length < 3) return '#000000';

    let [h, s, l] = hslParts.map(parseFloat);

    s /= 100;
    l /= 100;

    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;

    if (0 <= h && h < 60) {
        r = c; g = x; b = 0;
    } else if (60 <= h && h < 120) {
        r = x; g = c; b = 0;
    } else if (120 <= h && h < 180) {
        r = 0; g = c; b = x;
    } else if (180 <= h && h < 240) {
        r = 0; g = x; b = c;
    } else if (240 <= h && h < 300) {
        r = x; g = 0; b = c;
    } else if (300 <= h && h < 360) {
        r = c; g = 0; b = x;
    }

    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);

    const toHex = (c: number) => ('0' + c.toString(16)).slice(-2);

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

    