'use client';

import { useState, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { collection, orderBy, query, limit, Timestamp } from 'firebase/firestore';
import { X, Megaphone, Sparkles, AlertCircle, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

export interface AppUpdate {
  id: string;
  title: string;
  body: string;
  type: 'feature' | 'fix' | 'info' | 'alert';
  publishedAt: Timestamp | any;
  active: boolean;
}

const TYPE_CONFIG = {
  feature: {
    icon: Sparkles,
    gradient: 'from-violet-600 via-purple-600 to-indigo-600',
    badge: 'bg-white/20 text-white',
    label: 'New Feature',
  },
  fix: {
    icon: AlertCircle,
    gradient: 'from-emerald-600 via-teal-600 to-cyan-600',
    badge: 'bg-white/20 text-white',
    label: 'Bug Fix',
  },
  info: {
    icon: Info,
    gradient: 'from-blue-600 via-sky-600 to-cyan-500',
    badge: 'bg-white/20 text-white',
    label: 'Update',
  },
  alert: {
    icon: Megaphone,
    gradient: 'from-amber-500 via-orange-500 to-red-500',
    badge: 'bg-white/20 text-white',
    label: 'Notice',
  },
};

export function UpdateBanner() {
  const firestore = useFirestore();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  // Load dismissed IDs from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('dismissed_update_banners');
      if (stored) setDismissedIds(JSON.parse(stored));
    } catch {}
  }, []);

  const updatesQuery = useMemoFirebase(
    () =>
      firestore
        ? query(collection(firestore, 'app_updates'), orderBy('publishedAt', 'desc'), limit(5))
        : null,
    [firestore]
  );

  const { data: updates } = useCollection<AppUpdate>(updatesQuery);

  const visibleUpdates = updates?.filter(
    (u) => u.active && !dismissedIds.includes(u.id)
  ) ?? [];

  const dismiss = (id: string) => {
    const next = [...dismissedIds, id];
    setDismissedIds(next);
    try { localStorage.setItem('dismissed_update_banners', JSON.stringify(next)); } catch {}
  };

  if (visibleUpdates.length === 0) return null;

  // Show most recent update
  const update = visibleUpdates[0];
  const config = TYPE_CONFIG[update.type] ?? TYPE_CONFIG.info;
  const Icon = config.icon;

  const publishedDate = update.publishedAt?.toDate
    ? format(update.publishedAt.toDate(), 'd MMM yyyy')
    : '';

  return (
    <div
      className={cn(
        'relative w-full rounded-2xl overflow-hidden bg-gradient-to-r text-white shadow-lg',
        config.gradient
      )}
    >
      {/* Decorative circles */}
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 pointer-events-none" />
      <div className="absolute -right-4 top-8 h-24 w-24 rounded-full bg-white/10 pointer-events-none" />

      <div className="relative flex items-start gap-4 px-5 py-4">
        {/* Icon */}
        <div className="flex-shrink-0 mt-0.5 p-2 rounded-xl bg-white/20">
          <Icon className="h-5 w-5 text-white" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className={cn('text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full', config.badge)}>
              {config.label}
            </span>
            {publishedDate && (
              <span className="text-[10px] text-white/60">{publishedDate}</span>
            )}
            {visibleUpdates.length > 1 && (
              <span className="text-[10px] text-white/60">
                +{visibleUpdates.length - 1} more update{visibleUpdates.length > 2 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="font-bold text-sm leading-tight">{update.title}</p>
          <p className="text-xs text-white/80 mt-0.5 leading-snug">{update.body}</p>
        </div>

        {/* Dismiss */}
        <button
          onClick={() => dismiss(update.id)}
          className="flex-shrink-0 -mt-0.5 -mr-1 p-1.5 rounded-lg hover:bg-white/20 transition-colors"
          aria-label="Dismiss update"
        >
          <X className="h-4 w-4 text-white/80" />
        </button>
      </div>
    </div>
  );
}
