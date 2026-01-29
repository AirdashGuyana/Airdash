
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
import { useUnreadChats } from '@/hooks/use-unread-chats';

const bottomItems = [
    { href: '/billing', icon: CreditCard, label: 'Billing & Usage' },
    { href: '/settings', icon: Settings, label: 'Settings' },
]

export function AppSidebarNav() {
  const pathname = usePathname();
  const firestore = useFirestore();
  const { unreadCount } = useUnreadChats();
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const navItems = [
    { href: '/dashboard', icon: Home, label: 'Dashboard', notificationCount: 0 },
    { href: '/chat', icon: MessageSquare, label: 'Chat', notificationCount: unreadCount },
    { href: '/customers', icon: UserPlus, label: 'Customers', notificationCount: 0 },
    { href: '/transactions', icon: Receipt, label: 'Transactions', notificationCount: 0 },
    ...(companyProfile?.enablePrintQueue ? [{ href: '/queue', icon: List, label: 'Queue', notificationCount: 0 }] : []),
    { href: '/reports', icon: BarChart, label: 'Reports', notificationCount: 0 },
    { href: '/users', icon: Users, label: 'Users', notificationCount: 0 },
    { href: '/logs', icon: BookText, label: 'Activity Logs', notificationCount: 0 },
  ];

  const renderLink = (item: { href: string; icon: React.ElementType; label: string; notificationCount?: number }) => {
    const Icon = item.icon;
    const isActive = pathname.startsWith(item.href) && (item.href !== '/dashboard' || pathname === '/dashboard');
    return (
        <TooltipProvider key={item.href}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Link
                        href={item.href}
                        className={cn(
                        'relative flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground md:h-8 md:w-8',
                        isActive && 'bg-accent text-accent-foreground'
                        )}
                    >
                        <Icon className="h-5 w-5" />
                        <span className="sr-only">{item.label}</span>
                        {item.notificationCount && item.notificationCount > 0 && (
                            <div className="absolute top-0 right-0 flex h-4 w-4 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                                {item.notificationCount > 9 ? '9+' : item.notificationCount}
                            </div>
                        )}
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
