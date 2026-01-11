'use client';
import { Icons } from './icons';
import { AppSidebarNav } from './app-sidebar-nav';
import Link from 'next/link';

export function AppSidebar() {
  return (
    <aside className="hidden border-r bg-background md:block">
      <div className="flex h-full max-h-screen flex-col">
        <div className="flex h-14 items-center border-b px-4 lg:h-[60px] lg:px-6">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
            <Icons.logo className="h-6 w-6" />
            <span className="">Adroit Admin</span>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto">
         <AppSidebarNav />
        </div>
      </div>
    </aside>
  );
}
