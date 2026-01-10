'use client';

import {
  Home,
  Users,
  Settings,
  BookText,
  PanelLeft,
  UserPlus,
  Receipt,
  BarChart,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Button } from './ui/button';
import { Icons } from './icons';

const navItems = [
  { href: '/dashboard', icon: Home, label: 'Dashboard' },
  { href: '/customers', icon: UserPlus, label: 'Customers' },
  { href: '/transactions', icon: Receipt, label: 'Transactions' },
  { href: '/reports', icon: BarChart, label: 'Reports' },
  { href: '/users', icon: Users, label: 'Users' },
  { href: '/logs', icon: BookText, label: 'Activity Logs' },
];

const bottomItems = [
    { href: '/settings', icon: Settings, label: 'Settings' },
]

export function AppSidebar() {
  const pathname = usePathname();

  const renderNavItem = (item: { href: string, icon: React.ElementType, label: string }) => {
    const Icon = item.icon;
    const isActive = pathname === item.href;
    return (
        <Tooltip key={item.href}>
          <TooltipTrigger asChild>
            <Link
              href={item.href}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:text-foreground md:h-8 md:w-8 ${
                isActive
                  ? 'bg-primary text-primary-foreground hover:text-primary-foreground'
                  : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="sr-only">{item.label}</span>
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
    );
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-14 flex-col border-r bg-background sm:flex">
        <TooltipProvider>
            <nav className="flex flex-col items-center gap-4 px-2 sm:py-5">
            <Link
                href="#"
                className="group flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:h-8 md:w-8 md:text-base"
            >
                <Icons.logo className="h-4 w-4 transition-all group-hover:scale-110" />
                <span className="sr-only">Adroit Admin</span>
            </Link>
            {navItems.map(renderNavItem)}
            </nav>
            <nav className="mt-auto flex flex-col items-center gap-4 px-2 sm:py-5">
            {bottomItems.map(renderNavItem)}
            </nav>
        </TooltipProvider>
      </aside>
       <div className="sm:hidden">
        <Sheet>
            <SheetTrigger asChild>
            <Button size="icon" variant="outline" className="sm:hidden fixed top-4 left-4 z-20">
              <PanelLeft className="h-5 w-5" />
              <span className="sr-only">Toggle Menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="sm:max-w-xs">
            <SheetHeader>
                <SheetTitle className="sr-only">Main Menu</SheetTitle>
            </SheetHeader>
            <nav className="grid gap-6 text-lg font-medium">
              <Link
                href="#"
                className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
              >
                <Icons.logo className="h-5 w-5 transition-all group-hover:scale-110" />
                <span className="sr-only">Adroit Admin</span>
              </Link>
              {navItems.map(item => (
                <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-4 px-2.5 ${pathname === item.href ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                    <item.icon className="h-5 w-5" />
                    {item.label}
                </Link>
              ))}
               <Link
                    href="/settings"
                    className={`flex items-center gap-4 px-2.5 mt-auto ${pathname === "/settings" ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                >
                    <Settings className="h-5 w-5" />
                    Settings
                </Link>
            </nav>
          </SheetContent>
        </Sheet>
       </div>
    </>
  );
}
