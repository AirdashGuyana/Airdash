
'use client';

import { AppHeader } from '@/components/app-header';
import { AppSidebar } from '@/components/app-sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect } from 'react';
import { UnpaidBillBanner } from '@/components/unpaid-bill-banner';
import { ChatNotificationHandler } from '@/components/ChatNotificationHandler';
import { doc } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { User as AppUser } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Lock, LogOut } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { useAuth } from '@/firebase';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const pathname = usePathname();

  const userDocRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<AppUser>(userDocRef);

  // The print page has its own layout, so we don't render the main layout for it.
  if (pathname.includes('/print')) {
    return <>{children}</>;
  }

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
    }
  }, [isUserLoading, user, router]);

  const handleLogout = async () => {
    if (!auth) return;
    await signOut(auth);
    router.push('/login');
  };

  if (isUserLoading || !user || isProfileLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <div className="flex items-center space-x-4">
           <Skeleton className="h-12 w-12 rounded-full" />
           <div className="space-y-2">
             <Skeleton className="h-4 w-[250px]" />
             <Skeleton className="h-4 w-[200px]" />
           </div>
        </div>
      </div>
    );
  }

  // Admin access check
  if (!userProfile?.isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-4 text-center">
        <div className="max-w-md w-full space-y-6">
          <div className="bg-destructive/10 text-destructive rounded-full p-4 w-fit mx-auto">
            <Lock className="h-12 w-12" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tighter">Access Denied</h1>
            <p className="text-muted-foreground">
              Your account does not have administrator privileges. If you believe this is an error, please contact your system administrator.
            </p>
          </div>
          <Button onClick={handleLogout} variant="outline" className="w-full">
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  return (
     <div className="flex min-h-screen w-full flex-col bg-muted/40">
      <AppSidebar />
      <div className="flex flex-col sm:gap-4 sm:py-4 sm:pl-[4.75rem]">
        <AppHeader />
        <UnpaidBillBanner />
        <main className="grid flex-1 items-start gap-4 p-4 sm:px-6 sm:py-0 md:gap-8">
            <ChatNotificationHandler />
            {children}
        </main>
      </div>
    </div>
  );
}
