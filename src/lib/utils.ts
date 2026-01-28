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
