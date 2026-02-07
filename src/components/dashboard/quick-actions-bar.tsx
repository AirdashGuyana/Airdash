

'use client';

import { Camera, Plus, UserPlus, List, BarChart as BarChartIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuickIdCaptureDialog } from '@/components/dashboard/quick-id-capture-dialog';
import { AddCustomerDialog } from '@/components/customers/add-customer-dialog';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile } from '@/lib/types';
import { Skeleton } from '../ui/skeleton';

export function QuickActionsBar() {
  const router = useRouter();
  const firestore = useFirestore();
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile, isLoading } = useDoc<CompanyProfile>(companyProfileRef);

  return (
    <div className="bg-card border-b p-4 rounded-lg shadow-sm -mt-4 mb-6">
      <h3 className="text-base font-semibold mb-3 text-card-foreground px-2">Quick Actions</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <QuickIdCaptureDialog>
          <Button variant="outline" className="flex flex-col h-28 w-full items-center justify-center gap-2 bg-chart-4/10 text-chart-4 hover:bg-chart-4/20 hover:text-chart-4 border-chart-4/20">
            <Camera className="h-7 w-7" />
            <span className="text-sm font-semibold text-center">ID Capture</span>
          </Button>
        </QuickIdCaptureDialog>
        
        <AddCustomerDialog>
            <Button variant="outline" className="flex flex-col h-28 w-full items-center justify-center gap-2 bg-chart-2/10 text-chart-2 hover:bg-chart-2/20 hover:text-chart-2 border-chart-2/20">
                <UserPlus className="h-7 w-7" />
                <span className="text-sm font-semibold text-center">New Customer</span>
            </Button>
        </AddCustomerDialog>

        <Button asChild variant="outline" className="flex flex-col h-28 w-full items-center justify-center gap-2 bg-chart-3/10 text-chart-3 hover:bg-chart-3/20 hover:text-chart-3 border-chart-3/20">
            <Link href="/transactions">
                <Plus className="h-7 w-7" />
                <span className="text-sm font-semibold text-center">New Transaction</span>
            </Link>
        </Button>
        
        {isLoading ? <Skeleton className="h-28 w-full" /> : (
            companyProfile?.enablePrintQueue ? (
                <Button asChild variant="outline" className="flex flex-col h-28 w-full items-center justify-center gap-2 bg-chart-5/10 text-chart-5 hover:bg-chart-5/20 hover:text-chart-5 border-chart-5/20">
                    <Link href="/queue">
                        <List className="h-7 w-7" />
                        <span className="text-sm font-semibold text-center">Print Queue</span>
                    </Link>
                </Button>
            ) : (
                 <Button asChild variant="outline" className="flex flex-col h-28 w-full items-center justify-center gap-2 bg-chart-1/10 text-chart-1 hover:bg-chart-1/20 hover:text-chart-1 border-chart-1/20">
                    <Link href="/reports">
                        <BarChartIcon className="h-7 w-7" />
                        <span className="text-sm font-semibold text-center">View Reports</span>
                    </Link>
                </Button>
            )
        )}

      </div>
    </div>
  );
}
