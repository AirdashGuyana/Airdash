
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
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-14 flex-col border-r bg-background sm:flex">
        <nav className="flex flex-col items-center gap-4 px-2 sm:py-5">
             <Link
                href="/dashboard"
                className="group flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:h-8 md:w-8 md:text-base"
                >
                {isLoading ? (
                <Skeleton className="h-8 w-8 rounded-full" />
                ) : (
                companyProfile?.logoUrl && (
                    <div className="relative h-8 w-8 rounded-full overflow-hidden">
                    <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                    </div>
                )
                )}
                <span className="sr-only">{companyProfile?.name || 'Adroit Admin'}</span>
            </Link>
            <AppSidebarNav />
        </nav>
    </aside>
  );
}
