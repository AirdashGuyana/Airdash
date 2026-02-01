'use client';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { signOut } from 'firebase/auth';
import { LogOut, User as UserIcon, Home, BarChart, Users, BookText, Receipt, UserPlus, List, Settings, CreditCard, MessageSquare, Briefcase } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import { CompanyProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import Link from 'next/link';
import { Separator } from './ui/separator';
import { GoldPriceChart } from './gold-price-chart';
import { GydUsdRate } from './gyd-usd-rate';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { cn, generateColorFromString } from '@/lib/utils';
import { useUnreadChats } from '@/hooks/use-unread-chats';

export function AppHeader() {
  const auth = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { unreadCount } = useUnreadChats();

  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);
  
  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/login');
  };

  const colorClass = user ? generateColorFromString(user.uid) : '';

  return (
     <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
        <Sheet>
            <SheetTrigger asChild>
                <Button size="icon" variant="outline" className="sm:hidden">
                    <Home className="h-5 w-5" />
                    <span className="sr-only">Toggle Menu</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="left" className="sm:max-w-xs">
                <SheetHeader className="sr-only">
                    <SheetTitle>Navigation Menu</SheetTitle>
                </SheetHeader>
                <nav className="grid gap-6 text-lg font-medium">
                    <Link
                        href="/dashboard"
                        className="group flex h-12 w-12 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base"
                    >
                         {companyProfile?.logoUrl ? (
                            <div className="relative h-12 w-12 rounded-full overflow-hidden">
                                <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                            </div>
                        ) : null}
                        <span className="sr-only">{companyProfile?.name || 'Adroit Admin'}</span>
                    </Link>
                    <Link href="/dashboard" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><Home className="h-5 w-5" />Dashboard</Link>
                    <Link href="/customers" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><UserPlus className="h-5 w-5" />Customers</Link>
                    <Link href="/transactions" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><Receipt className="h-5 w-5" />Transactions</Link>
                    {companyProfile?.enablePrintQueue && <Link href="/queue" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><List className="h-5 w-5" />Queue</Link>}
                    <Link href="/reports" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><BarChart className="h-5 w-5" />Reports</Link>
                    <Link href="/users" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><Users className="h-5 w-5" />Users</Link>
                    <Link href="/logs" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><BookText className="h-5 w-5" />Activity Logs</Link>
                    <Separator className="my-2" />
                    <Link href="/master-management" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><Briefcase className="h-5 w-5" />Master Management</Link>
                    <Link href="/billing" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><CreditCard className="h-5 w-5" />Billing</Link>
                    <Link href="/settings" className="flex items-center gap-4 px-2.5 text-muted-foreground hover:text-foreground"><Settings className="h-5 w-5" />Settings</Link>
                </nav>
            </SheetContent>
        </Sheet>
      
      <div className="flex-1" />

      <div className="hidden items-center gap-6 sm:flex">
          <GoldPriceChart />
          <GydUsdRate />
      </div>

      <Button asChild variant="ghost" size="icon" className="relative hidden sm:inline-flex">
        <Link href="/chat">
          <MessageSquare />
          <span className="sr-only">Chat</span>
          {unreadCount > 0 && (
            <div className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-xs font-bold text-destructive-foreground">
                {unreadCount > 9 ? '9+' : unreadCount}
            </div>
          )}
        </Link>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="overflow-hidden rounded-full"
          >
            <Avatar className="h-9 w-9">
              <AvatarImage src={user?.photoURL || undefined} alt="User Avatar" />
              <AvatarFallback className={cn(colorClass, 'font-bold')}>
                {user?.displayName?.charAt(0).toUpperCase() || <UserIcon />}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{user?.displayName || user?.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => router.push('/settings')}>Settings</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
