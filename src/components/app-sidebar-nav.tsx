
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Users, BookText, UserPlus, Receipt, BarChart, Settings, List, CreditCard, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile } from '@/lib/types';

const bottomItems = [
    { href: '/billing', icon: CreditCard, label: 'Billing & Usage' },
    { href: '/settings', icon: Settings, label: 'Settings' },
]

export function AppSidebarNav() {
  const pathname = usePathname();
  const firestore = useFirestore();
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const navItems = [
    { href: '/dashboard', icon: Home, label: 'Dashboard' },
    { href: '/chat', icon: MessageSquare, label: 'Chat' },
    { href: '/customers', icon: UserPlus, label: 'Customers' },
    { href: '/transactions', icon: Receipt, label: 'Transactions' },
    ...(companyProfile?.enablePrintQueue ? [{ href: '/queue', icon: List, label: 'Queue' }] : []),
    { href: '/reports', icon: BarChart, label: 'Reports' },
    { href: '/users', icon: Users, label: 'Users' },
    { href: '/logs', icon: BookText, label: 'Activity Logs' },
  ];

  const renderLink = (item: { href: string; icon: React.ElementType; label: string }) => {
    const Icon = item.icon;
    const isActive = pathname.startsWith(item.href) && (item.href !== '/dashboard' || pathname === '/dashboard');
    return (
        <TooltipProvider key={item.href}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Link
                        href={item.href}
                        className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8',
                        isActive && 'bg-accent text-accent-foreground'
                        )}
                    >
                        <Icon className="h-5 w-5" />
                        <span className="sr-only">{item.label}</span>
                    </Link>
                </TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
  };
  
  return (
     <>
        <nav className="flex flex-col items-center gap-4 px-2">
            {navItems.map(renderLink)}
        </nav>
        <nav className="mt-auto flex flex-col items-center gap-4 px-2 sm:py-5">
            {bottomItems.map(renderLink)}
        </nav>
    </>
  );
}
