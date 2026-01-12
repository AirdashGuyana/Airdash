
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
import { LogOut, User as UserIcon, Menu } from 'lucide-react';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import { AppSidebarNav } from './app-sidebar-nav';
import { CompanyProfile } from '@/lib/types';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import Link from 'next/link';
import { GoldPriceChart } from './gold-price-chart';
import { GydUsdRate } from './gyd-usd-rate';
import { Separator } from './ui/separator';

export function AppHeader() {
  const auth = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();

  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);
  
  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/login');
  };

  return (
    <header className="flex h-14 items-center justify-between gap-4 border-b bg-background px-4 lg:h-[60px] lg:px-6 sticky top-0 z-30">
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="shrink-0 md:hidden">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle navigation menu</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex flex-col p-0 w-[280px]">
                 <SheetHeader className="p-4 border-b">
                    <SheetTitle>
                        <Link href="/dashboard" className="flex items-center gap-2 font-semibold text-left">
                            {companyProfile?.logoUrl ? (
                                <div className="relative h-8 w-8">
                                  <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover rounded-full" />
                                </div>
                            ) : null}
                            <span>{companyProfile?.name || 'Adroit Admin'}</span>
                        </Link>
                    </SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                    <AppSidebarNav isMobile={true} />
                </div>
            </SheetContent>
        </Sheet>
      
      <div className="w-full flex-1 flex items-center justify-center gap-4">
        {pathname === '/transactions' && (
          <>
            <GoldPriceChart />
            <Separator orientation="vertical" className="h-8" />
            <GydUsdRate />
          </>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            className="overflow-hidden rounded-full"
          >
            {user?.photoURL ? (
              <Image
                src={user.photoURL}
                width={36}
                height={36}
                alt="Avatar"
                className="overflow-hidden rounded-full"
              />
            ) : (
                <UserIcon className="h-5 w-5" />
            )}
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
