'use client';

import { CustomerAuthProvider, useCustomerAuth } from '@/app/portal/customer-auth';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, LogOut, User as UserIcon, LayoutDashboard, Receipt } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile, Customer } from '@/lib/types';
import Image from 'next/image';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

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

    const initials = customer?.name
        ? customer.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
        : '?';

    return (
        <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-background/80 backdrop-blur-xl shadow-sm">
            <div className="mx-auto max-w-5xl flex h-16 items-center justify-between px-4 sm:px-6">
                {/* Logo + Company Name */}
                <Link href="/portal/dashboard" className="flex items-center gap-2.5" prefetch={false}>
                    {isProfileLoading ? (
                        <Skeleton className="h-9 w-9 rounded-full" />
                    ) : companyProfile?.logoUrl ? (
                        <div className="relative h-9 w-9 rounded-full overflow-hidden ring-2 ring-primary/30">
                            <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                        </div>
                    ) : (
                        <div className="h-9 w-9 rounded-full bg-primary flex items-center justify-center">
                            <span className="text-primary-foreground text-sm font-bold">V</span>
                        </div>
                    )}
                    <span className="text-base font-semibold text-foreground hidden sm:block">
                        {isProfileLoading ? <Skeleton className="h-5 w-32" /> : (companyProfile?.name || 'Customer Portal')}
                    </span>
                </Link>

                {/* Right side — customer name + logout */}
                <div className="flex items-center gap-3">
                    {customer ? (
                        <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8 border border-primary/20">
                                <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                                    {initials}
                                </AvatarFallback>
                            </Avatar>
                            <span className="font-medium text-sm hidden sm:block text-foreground">{customer.name}</span>
                        </div>
                    ) : (
                        <Skeleton className="h-8 w-24 rounded-full" />
                    )}
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={logout}
                        className="text-muted-foreground hover:text-foreground gap-1.5"
                    >
                        <LogOut className="h-4 w-4" />
                        <span className="hidden sm:inline">Logout</span>
                    </Button>
                </div>
            </div>
        </header>
    );
}

/** Bottom tab bar for mobile navigation */
function MobileTabBar({ activeTab, onTabChange }: { activeTab: 'profile' | 'transactions'; onTabChange: (tab: 'profile' | 'transactions') => void }) {
    return (
        <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border/40 bg-background/90 backdrop-blur-xl sm:hidden">
            <div className="grid grid-cols-2 h-16">
                <button
                    onClick={() => onTabChange('profile')}
                    className={cn(
                        'flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
                        activeTab === 'profile'
                            ? 'text-primary'
                            : 'text-muted-foreground hover:text-foreground'
                    )}
                >
                    <UserIcon className="h-5 w-5" />
                    Profile
                </button>
                <button
                    onClick={() => onTabChange('transactions')}
                    className={cn(
                        'flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
                        activeTab === 'transactions'
                            ? 'text-primary'
                            : 'text-muted-foreground hover:text-foreground'
                    )}
                >
                    <Receipt className="h-5 w-5" />
                    Transactions
                </button>
            </div>
        </nav>
    );
}


function PortalLayoutContent({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const firestore = useFirestore();
    const [isClient, setIsClient] = useState(false);
    const [customerId, setCustomerId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'profile' | 'transactions'>('profile');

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

    if (pathname === '/portal/login' || pathname === '/portal/force-change-pin') {
        return <>{children}</>;
    }

    if (!isClient || isCustomerLoading || (!customer && customerId)) {
        return (
            <div className="flex h-screen w-screen items-center justify-center bg-background">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="relative flex min-h-screen flex-col bg-muted/30">
            <PortalHeader />
            <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 pb-24 sm:pb-8">
                {/* Pass activeTab context via data attribute for the dashboard page to read */}
                <div data-portal-tab={activeTab}>
                    {children}
                </div>
            </main>
            <MobileTabBar activeTab={activeTab} onTabChange={setActiveTab} />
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
