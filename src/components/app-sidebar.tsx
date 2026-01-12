
'use client';
import { AppSidebarNav } from './app-sidebar-nav';
import Link from 'next/link';
import Image from 'next/image';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile } from '@/lib/types';
import { Skeleton } from './ui/skeleton';

export function AppSidebar() {
  const firestore = useFirestore();
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile, isLoading } = useDoc<CompanyProfile>(companyProfileRef);

  return (
    <aside className="hidden border-r bg-background md:block">
      <div className="flex h-full max-h-screen flex-col">
        <div className="flex h-14 items-center border-b px-4 lg:h-[60px] lg:px-6">
          <Link href="/dashboard" className="flex items-center gap-3 font-semibold">
            {isLoading ? (
              <Skeleton className="h-6 w-6 rounded-full" />
            ) : (
              companyProfile?.logoUrl && (
                <div className="relative h-6 w-6">
                  <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover rounded-full" />
                </div>
              )
            )}
            <span className="">{isLoading ? <Skeleton className="h-5 w-24" /> : (companyProfile?.name || 'Adroit Admin')}</span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto">
         <AppSidebarNav />
        </div>
      </div>
    </aside>
  );
}
