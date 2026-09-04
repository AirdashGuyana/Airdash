'use client';

import React from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Tag,
  DatabaseZap,
  FileSpreadsheet,
  FileText,
  Files,
  CreditCard,
  CheckCircle2,
  Info,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface PricingItem {
  id: 'ggb' | 'fiu' | 'declaration_docx' | 'declaration_xlsx' | 'declaration_both';
  category: 'ggb' | 'fiu' | 'declaration';
  name: string;
  badge: string;
  price: number;
  unit: string;
  description: string;
  icon: React.ElementType;
  iconColor: string;
  iconBg: string;
}

export const PLATFORM_PRICING: PricingItem[] = [
  {
    id: 'ggb',
    category: 'ggb',
    name: 'GGB Batch Injector',
    badge: 'Injection Tool',
    price: 800,
    unit: 'Per Batch Injection',
    description: 'Automatic pre-filling and verification of Guyana Gold Board official extraction spreadsheets.',
    icon: DatabaseZap,
    iconColor: 'text-amber-500',
    iconBg: 'bg-amber-500/10 border-amber-500/20',
  },
  {
    id: 'fiu',
    category: 'fiu',
    name: 'FIU Monthly Report',
    badge: 'Regulatory Compliance',
    price: 1500,
    unit: 'Per Monthly Export',
    description: 'Pre-formatted regulatory AML/CFT compliance return for the Financial Intelligence Unit.',
    icon: FileSpreadsheet,
    iconColor: 'text-emerald-500',
    iconBg: 'bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'declaration_docx',
    category: 'declaration',
    name: 'Yearly Word Declaration (.docx)',
    badge: 'Tax Document',
    price: 500,
    unit: 'Per Compiled Document',
    description: 'Formal certified declaration with official letterhead, seal, and signature block for submission to GRA.',
    icon: FileText,
    iconColor: 'text-blue-500',
    iconBg: 'bg-blue-500/10 border-blue-500/20',
  },
  {
    id: 'declaration_xlsx',
    category: 'declaration',
    name: 'Yearly Statement Ledger (.xlsx)',
    badge: 'Audit Ledger',
    price: 500,
    unit: 'Per Compiled Statement',
    description: 'Detailed Guyana Gold Board yearly purchase statement with transaction breakdown and auto-sum totals.',
    icon: FileSpreadsheet,
    iconColor: 'text-indigo-500',
    iconBg: 'bg-indigo-500/10 border-indigo-500/20',
  },
  {
    id: 'declaration_both',
    category: 'declaration',
    name: 'Declaration Bundle (Word + Excel)',
    badge: 'Full Package',
    price: 1000,
    unit: 'Per Combined Download',
    description: 'Simultaneous compilation and download of both formal Word certificate ($500) and Excel ledger ($500).',
    icon: Files,
    iconColor: 'text-primary',
    iconBg: 'bg-primary/10 border-primary/20',
  },
];

interface PricingSheetProps {
  highlightCategory?: 'ggb' | 'fiu' | 'declaration';
  triggerClassName?: string;
  triggerVariant?: 'default' | 'outline' | 'secondary' | 'ghost';
  triggerSize?: 'default' | 'sm' | 'lg' | 'icon';
  customTrigger?: React.ReactNode;
}

export function PricingSheet({
  highlightCategory,
  triggerClassName,
  triggerVariant = 'outline',
  triggerSize = 'sm',
  customTrigger,
}: PricingSheetProps) {
  const formatGYD = (amount: number) =>
    `GYD $${new Intl.NumberFormat('en-US', { minimumFractionDigits: 0 }).format(amount)}`;

  return (
    <Sheet>
      <SheetTrigger asChild>
        {customTrigger ? (
          customTrigger
        ) : (
          <Button
            variant={triggerVariant}
            size={triggerSize}
            className={cn(
              'gap-2 rounded-xl text-xs font-bold shadow-sm transition-all hover:border-primary/40',
              triggerClassName
            )}
          >
            <Tag className="h-3.5 w-3.5 text-primary" />
            <span>Pricing Sheet</span>
          </Button>
        )}
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl p-0 flex flex-col justify-between overflow-hidden bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl border-l border-border/40"
      >
        {/* Header */}
        <div className="p-6 pb-4 border-b border-border/20 bg-zinc-50/50 dark:bg-zinc-900/30">
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
              <Tag className="h-4 w-4" />
            </div>
            <SheetTitle className="text-lg font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
              Trader Pricing & Rate Card
            </SheetTitle>
          </div>
          <SheetDescription className="text-xs text-zinc-500 dark:text-zinc-400">
            Official fee schedule for automated document compilation, injection tools, and regulatory returns.
          </SheetDescription>
        </div>

        {/* Scrollable Pricing Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Rate Notice */}
          <div className="p-3.5 bg-primary/5 border border-primary/20 rounded-2xl flex items-start gap-3">
            <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <span className="font-bold text-zinc-900 dark:text-zinc-100">Transparent Billing:</span> Usage is tracked automatically in real time and aggregated onto your monthly account invoice under{' '}
              <Link href="/billing" className="font-bold text-primary underline hover:opacity-80">
                Billing & Usage
              </Link>.
            </div>
          </div>

          {/* Pricing Table / Cards */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Services & Standard Rates
            </h3>

            <div className="space-y-2.5">
              {PLATFORM_PRICING.map((item) => {
                const isHighlighted = highlightCategory && item.category === highlightCategory;
                const Icon = item.icon;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'p-4 rounded-2xl border transition-all',
                      isHighlighted
                        ? 'bg-primary/5 border-primary/40 shadow-sm ring-1 ring-primary/20'
                        : 'bg-white/60 dark:bg-zinc-900/40 border-border/20 hover:border-border/40'
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className={cn('p-2.5 rounded-xl border shrink-0', item.iconBg)}>
                          <Icon className={cn('h-4 w-4', item.iconColor)} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-zinc-900 dark:text-zinc-50">
                              {item.name}
                            </span>
                            {isHighlighted && (
                              <Badge variant="default" className="text-[9px] font-bold px-1.5 py-0 h-4 bg-primary text-primary-foreground">
                                Active Page
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-black text-zinc-900 dark:text-zinc-50">
                          {formatGYD(item.price)}
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mt-0.5">
                          {item.unit}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fee Calculation Summary Box */}
          <div className="p-4 rounded-2xl bg-zinc-100/60 dark:bg-zinc-900/40 border border-border/20 space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              How Charges Are Applied
            </h4>
            <ul className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1.5 list-disc list-inside">
              <li>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">GGB Injections:</span> Billed upon successful generation of each batch file.
              </li>
              <li>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">FIU Reports:</span> Billed per generated monthly AML compliance return.
              </li>
              <li>
                <span className="font-bold text-zinc-800 dark:text-zinc-200">Declarations:</span> $500 for Word DOCX, $500 for Excel XLSX, or $1,000 when choosing the simultaneous download bundle.
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border/20 bg-zinc-50/50 dark:bg-zinc-900/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground font-medium">Monthly Itemized Billing</span>
          </div>
          <Button asChild size="sm" className="rounded-xl text-xs font-bold gap-2">
            <Link href="/billing">
              <span>View Usage & Invoices</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
