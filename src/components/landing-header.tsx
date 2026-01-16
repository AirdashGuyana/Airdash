
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MountainIcon } from 'lucide-react';
import Image from 'next/image';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { CompanyProfile } from '@/lib/types';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Skeleton } from './ui/skeleton';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

export function LandingHeader() {
  const firestore = useFirestore();
  const companyProfileRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'company_profile', 'main') : null),
    [firestore]
  );
  const { data: companyProfile, isLoading } = useDoc<CompanyProfile>(companyProfileRef);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <header className={cn(
        "sticky top-0 z-50 px-4 lg:px-6 h-16 flex items-center transition-all duration-300",
        isScrolled ? 'bg-background/50 backdrop-blur-lg border-b border-white/10' : 'bg-transparent'
    )}>
      <Link href="#" className="flex items-center justify-center gap-2" prefetch={false}>
        {isLoading ? (
            <Skeleton className="h-8 w-8 rounded-full" />
        ) : companyProfile?.logoUrl ? (
          <div className="relative h-8 w-8">
            <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover rounded-full" />
          </div>
        ) : (
          <MountainIcon className="h-6 w-6" />
        )}
        <span className="font-semibold text-foreground">
            {isLoading ? <Skeleton className="h-5 w-24" /> : (companyProfile?.name || 'Adroit Admin')}
        </span>
      </Link>
      <nav className="ml-auto flex gap-4 sm:gap-6">
        <Button asChild variant="default" className="shadow-lg shadow-primary/20">
          <Link href="/login">Login</Link>
        </Button>
      </nav>
    </header>
  );
}
