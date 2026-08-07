'use client';

import { AppSidebarNav } from './app-sidebar-nav';
import Link from 'next/link';
import Image from 'next/image';
import { useFirestore, useMemoFirebase, useUser, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { CompanyProfile } from '@/lib/types';
import { Skeleton } from './ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Button } from '@/components/ui/button';
import { LogOut, User as UserIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { cn, generateColorFromString } from '@/lib/utils';

export function AppSidebar() {
  const auth = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile, isLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/login');
  };

  const colorClass = user ? generateColorFromString(user.uid) : '';

  return (
    <aside className="fixed left-3 top-3 bottom-3 z-20 hidden w-14 flex-col rounded-2xl border border-border/40 bg-white/70 dark:bg-zinc-950/70 backdrop-blur-lg sm:flex justify-between py-4 shadow-lg">
        <div className="flex flex-col items-center gap-4 px-2 flex-1 w-full min-h-0">
             <Link
                href="/dashboard"
                className="group flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:text-base mb-2"
                >
                {isLoading ? (
                <Skeleton className="h-10 w-10 rounded-full" />
                ) : (
                companyProfile?.logoUrl && (
                    <div className="relative h-10 w-10 rounded-full overflow-hidden">
                    <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                    </div>
                )
                )}
                <span className="sr-only">{companyProfile?.name || 'Adroit Admin'}</span>
            </Link>
            <AppSidebarNav />
        </div>

        {/* User Profile Dropdown at the very bottom */}
        {user && (
          <div className="flex flex-col items-center px-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="overflow-hidden rounded-full h-9 w-9 border-emerald-500/20 hover:border-emerald-500/40"
                >
                  <Avatar className="h-9 w-9">
                    <AvatarImage src={user.photoURL || undefined} alt="User Avatar" />
                    <AvatarFallback className={cn(colorClass, 'font-bold text-xs')}>
                      {user.displayName?.charAt(0).toUpperCase() || <UserIcon className="h-4 w-4" />}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="right" className="ml-2">
                <DropdownMenuLabel>{user.displayName || user.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/settings')}>Settings</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:bg-destructive/10">
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
    </aside>
  );
}
