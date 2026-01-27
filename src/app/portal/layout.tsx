'use client';

import { CustomerAuthProvider, useCustomerAuth } from '@/app/portal/customer-auth';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, LogOut, User as UserIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile, Customer } from '@/lib/types';
import Image from 'next/image';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';

function PortalHeader() {
    const { logout } = useCustomerAuth();
    const [customerId, setCustomerId] = useState<string | null>(null);
    const firestore = useFirestore();

    useEffect(() => {
        setCustomerId(sessionStorage.getItem('customerId'));
    }, []);

    const customerRef = useMemoFirebase(() => customerId ? doc(firestore, 'customers', customerId) : null, [firestore, customerId]);
    const { data: customer } = useDoc<Customer>(customerRef);
    
    const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, 'company_profile', 'main') : null, [firestore]);
    const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    return (
        <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur-lg">
            <div className="container flex h-16 items-center space-x-4 sm:justify-between sm:space-x-0">
                 <Link href="/portal/dashboard" className="flex items-center justify-center gap-2" prefetch={false}>
                    {isProfileLoading ? (
                        <Skeleton className="h-10 w-10 rounded-full" />
                    ) : companyProfile?.logoUrl ? (
                    <div className="relative h-10 w-10">
                        <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover rounded-full" />
                    </div>
                    ) : null}
                    <span className="text-lg font-semibold text-foreground">
                        {isProfileLoading ? <Skeleton className="h-6 w-28" /> : (companyProfile?.name || 'Adroit Admin')}
                    </span>
                 </Link>
                <div className="flex flex-1 items-center justify-end space-x-4">
                    <div className="flex items-center gap-2">
                        <UserIcon className="h-5 w-5 text-muted-foreground" />
                        <span className="font-medium text-sm">{customer?.name || <Skeleton className="h-5 w-24" />}</span>
                    </div>
                    <Button variant="ghost" size="sm" onClick={logout}>
                        <LogOut className="mr-2 h-4 w-4" />
                        Logout
                    </Button>
                </div>
            </div>
        </header>
    );
}


function PortalLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const [isClient, setIsClient] = useState(false);
  const [customerId, setCustomerId] = useState<string | null>(null);

  useEffect(() => {
    setIsClient(true);
    setCustomerId(sessionStorage.getItem('customerId'));
  }, []);

  const customerRef = useMemoFirebase(() => customerId ? doc(firestore, 'customers', customerId) : null, [firestore, customerId]);
  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);
  
  useEffect(() => {
    if (!isClient || isCustomerLoading) return;

    if (!customerId && pathname !== '/portal/login') {
      router.replace('/portal/login');
    } else if (customer && customer.portalPinHasBeenChanged === false && pathname !== '/portal/force-change-pin') {
      router.replace('/portal/force-change-pin');
    }
  }, [router, pathname, isClient, customerId, customer, isCustomerLoading]);

  // If we are on the login page, don't show the header
  if (pathname === '/portal/login') {
    return <>{children}</>;
  }
  
  // While checking session or loading customer data, show a loader
  if (!isClient || isCustomerLoading || (!customer && customerId) ) {
      return (
            <div className="flex h-screen w-screen items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
      )
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <PortalHeader />
      <main className="flex-1 container py-8">{children}</main>
    </div>
  );
}


export default function CustomerPortalLayout({ children }: { children: React.ReactNode }) {
    return (
        <CustomerAuthProvider>
            <PortalLayoutContent>{children}</PortalLayoutContent>
        </CustomerAuthProvider>
    );
}
