'use client';

import { Camera, Plus, UserPlus, List, BarChart as BarChartIcon, FileSpreadsheet, QrCode } from 'lucide-react';
import { QuickIdCaptureDialog } from '@/components/dashboard/quick-id-capture-dialog';
import { AddCustomerDialog } from '@/components/customers/add-customer-dialog';
import { GgbQrScannerDialog } from '@/components/dashboard/ggb-qr-scanner-dialog';
import Link from 'next/link';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile } from '@/lib/types';
import { Skeleton } from '../ui/skeleton';
import { Card, CardContent } from '../ui/card';
import { cn } from '@/lib/utils';

interface ToolItem {
  id: string;
  label: string;
  description: string;
  colorClass: string;
  icon: React.ElementType;
  render: (children: React.ReactNode) => React.ReactNode;
}

export function QuickActionsBar() {
  const firestore = useFirestore();
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile, isLoading } = useDoc<CompanyProfile>(companyProfileRef);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 w-full">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  // Define tools configuration with helpful description strings
  const tools: ToolItem[] = [
    {
      id: 'id-capture',
      label: 'ID Scanner',
      description: 'Scan customer IDs',
      colorClass: 'text-rose-500 bg-rose-500/5 border-rose-500/10 hover:border-rose-500/30 hover:bg-rose-500/10',
      icon: Camera,
      render: (children) => (
        <QuickIdCaptureDialog key="id-capture">
          {children}
        </QuickIdCaptureDialog>
      )
    },
    {
      id: 'new-customer',
      label: 'New Customer',
      description: 'Add new profile',
      colorClass: 'text-emerald-500 bg-emerald-500/5 border-emerald-500/10 hover:border-emerald-500/30 hover:bg-emerald-500/10',
      icon: UserPlus,
      render: (children) => (
        <AddCustomerDialog key="new-customer">
          {children}
        </AddCustomerDialog>
      )
    },
    {
      id: 'new-transaction',
      label: 'New Order',
      description: 'Create purchase',
      colorClass: 'text-amber-500 bg-amber-500/5 border-amber-500/10 hover:border-amber-500/30 hover:bg-amber-500/10',
      icon: Plus,
      render: (children) => (
        <Link href="/transactions" key="new-transaction" className="block w-full">
          {children}
        </Link>
      )
    },
    {
      id: 'ggb-injector',
      label: 'GGB Injector',
      description: 'Create GGB report',
      colorClass: 'text-cyan-500 bg-cyan-500/5 border-cyan-500/10 hover:border-cyan-500/30 hover:bg-cyan-500/10',
      icon: FileSpreadsheet,
      render: (children) => (
        <Link href="/ggb-extractor" key="ggb-injector" className="block w-full">
          {children}
        </Link>
      )
    },
    {
      id: 'ggb-qr-scanner',
      label: 'Scan Receipts',
      description: 'Queue GGB receipts',
      colorClass: 'text-teal-500 bg-teal-500/5 border-teal-500/10 hover:border-teal-500/30 hover:bg-teal-500/10',
      icon: QrCode,
      render: (children) => (
        <GgbQrScannerDialog key="ggb-qr-scanner">
          {children}
        </GgbQrScannerDialog>
      )
    },
    ...(companyProfile?.enablePrintQueue
      ? [
          {
            id: 'print-queue',
            label: 'Print Queue',
            description: 'Manage prints',
            colorClass: 'text-indigo-500 bg-indigo-500/5 border-indigo-500/10 hover:border-indigo-500/30 hover:bg-indigo-500/10',
            icon: List,
            render: (children: React.ReactNode) => (
              <Link href="/queue" key="print-queue" className="block w-full">
                {children}
              </Link>
            )
          }
        ]
      : [
          {
            id: 'view-reports',
            label: 'View Reports',
            description: 'Analyze reports',
            colorClass: 'text-purple-500 bg-purple-500/5 border-purple-500/10 hover:border-purple-500/30 hover:bg-purple-500/10',
            icon: BarChartIcon,
            render: (children: React.ReactNode) => (
              <Link href="/reports" key="view-reports" className="block w-full">
                {children}
              </Link>
            )
          }
        ]
    )
  ];

  return (
    <div className="grid grid-cols-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4 w-full">
      {tools.map((tool) => {
        const itemContent = (
          <Card className={cn(
            "h-24 sm:h-20 rounded-2xl cursor-pointer border text-center sm:text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md overflow-hidden flex flex-col sm:flex-row items-center sm:items-stretch justify-center sm:justify-start p-2 sm:p-0",
            tool.colorClass
          )}>
            <CardContent className="p-0 flex flex-col sm:flex-row w-full items-center sm:items-stretch justify-center sm:justify-start">
              {/* Left/Top Side: Centered Icon */}
              <div className="shrink-0 flex items-center justify-center bg-foreground/[0.02] sm:border-r border-border/5 mb-1.5 sm:mb-0 sm:w-14">
                <div className="p-1.5 rounded-lg bg-background/50 border border-border/10 shadow-sm flex items-center justify-center">
                  <tool.icon className="h-5 w-5" />
                </div>
              </div>

              {/* Right/Bottom Side: Margined Left Title and Description */}
              <div className="flex-1 flex flex-col justify-center items-center sm:items-start pl-0 sm:pl-3 pr-0 sm:pr-2 min-w-0 w-full">
                <p className="text-[10px] sm:text-xs font-black tracking-tight text-foreground leading-tight whitespace-nowrap truncate w-full">
                  {tool.label}
                </p>
                <p className="text-[9px] sm:text-[10px] leading-tight text-muted-foreground mt-0.5 font-medium whitespace-nowrap truncate w-full">
                  {tool.description}
                </p>
              </div>
            </CardContent>
          </Card>
        );

        return (
          <div key={tool.id} className="w-full">
            {tool.render(itemContent)}
          </div>
        );
      })}
    </div>
  );
}
