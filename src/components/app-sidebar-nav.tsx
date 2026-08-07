'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Users, BookText, UserPlus, Receipt, BarChart, Settings, List, CreditCard, MessageSquare, Briefcase, TrendingUp, FileSpreadsheet, FileCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile } from '@/lib/types';
import { useUnreadChats } from '@/hooks/use-unread-chats';

export function AppSidebarNav() {
  const pathname = usePathname();
  const firestore = useFirestore();
  const { unreadCount } = useUnreadChats();
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const bottomItems = [
    { href: '/chat', icon: MessageSquare, label: 'Live Chat', notificationCount: unreadCount },
    { href: '/master-management', icon: Briefcase, label: 'Master Management' },
    { href: '/billing', icon: CreditCard, label: 'Billing & Usage' },
    { href: '/settings', icon: Settings, label: 'Settings' },
  ];

  const navItems = [
    { href: '/dashboard', icon: Home, label: 'Dashboard' },
    { href: '/customers', icon: UserPlus, label: 'Customers' },
    { href: '/transactions', icon: Receipt, label: 'Transactions' },
    { href: '/accounting', icon: TrendingUp, label: 'Accounting' },
    ...(companyProfile?.enablePrintQueue ? [{ href: '/queue', icon: List, label: 'Queue' }] : []),
    { href: '/reports', icon: BarChart, label: 'Reports' },
    { href: '/declaration', icon: FileCheck, label: 'Declarations' },
    { href: '/ggb-extractor', icon: FileSpreadsheet, label: 'GGB Injector' },
    { href: '/users', icon: Users, label: 'Users' },
    { href: '/logs', icon: BookText, label: 'Activity Logs' },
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
                        'relative flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-all duration-200 md:h-8.5 md:w-8.5',
                        isActive && 'bg-primary/10 border border-primary/20 text-primary hover:text-primary dark:hover:text-primary shadow-sm'
                        )}
                    >
                        <Icon className={cn("h-[18px] w-[18px] transition-transform duration-200", isActive && "scale-105")} />
                        <span className="sr-only">{item.label}</span>
                        
                        {/* Apple vertical tab indicator strip */}
                        {isActive && (
                            <div className="absolute -left-1 w-[3px] h-4 bg-primary rounded-r-full" />
                        )}

                        {item.notificationCount && item.notificationCount > 0 && (
                            <div className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-black text-white shadow-sm shadow-rose-500/20">
                                {item.notificationCount > 9 ? '9+' : item.notificationCount}
                            </div>
                        )}
                    </Link>
                </TooltipTrigger>
                <TooltipContent side="right" className="font-bold text-[10px] px-2.5 py-1 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md shadow-md border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 ml-1">{item.label}</TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
  };
  
  return (
    <div
      className="flex-1 w-full overflow-y-auto overflow-x-hidden flex flex-col justify-between py-2 gap-4"
      style={{ scrollbarWidth: 'none' }}
    >
        <nav className="flex flex-col items-center gap-4 px-2">
            {navItems.map(renderLink)}
        </nav>
        <nav className="mt-auto flex flex-col items-center gap-4 px-2 pt-4">
            {bottomItems.map(renderLink)}
        </nav>
    </div>
  );
}
