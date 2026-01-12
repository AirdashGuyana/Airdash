
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Users, BookText, UserPlus, Receipt, BarChart, Settings, List } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion';

const navItems = [
  { href: '/dashboard', icon: Home, label: 'Dashboard' },
  { href: '/customers', icon: UserPlus, label: 'Customers' },
  { href: '/transactions', icon: Receipt, label: 'Transactions' },
  { href: '/queue', icon: List, label: 'Queue' },
  { href: '/reports', icon: BarChart, label: 'Reports' },
  { href: '/users', icon: Users, label: 'Users' },
  { href: '/logs', icon: BookText, label: 'Activity Logs' },
];

const bottomItems = [
    { href: '/settings', icon: Settings, label: 'Settings' },
]

export function AppSidebarNav({ isMobile = false }: { isMobile?: boolean }) {
  const pathname = usePathname();

  const renderLink = (item: { href: string; icon: React.ElementType; label: string }) => {
    const Icon = item.icon;
    const isActive = pathname.startsWith(item.href) && (item.href !== '/' || pathname === '/');
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          'flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-all hover:text-primary',
          isActive && 'bg-muted text-primary'
        )}
      >
        <Icon className="h-4 w-4" />
        {item.label}
      </Link>
    );
  };
  
  return (
     <div className="flex h-full flex-col">
        <nav className={cn("grid items-start gap-1 p-2 text-sm font-medium lg:p-4", isMobile && "p-4")}>
          {navItems.map(renderLink)}
        </nav>
        <nav className={cn("mt-auto grid items-start gap-1 p-2 text-sm font-medium lg:p-4", isMobile && "p-4")}>
          {bottomItems.map(renderLink)}
        </nav>
    </div>
  );
}
