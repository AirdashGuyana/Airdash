
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MountainIcon, Bot, Zap, BarChart } from 'lucide-react';
import Image from 'next/image';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { CompanyProfile } from '@/lib/types';
import { initializeFirebase } from '@/firebase';
import { getDoc } from 'firebase/firestore';

async function getCompanyProfile() {
    // This is a server component, so we can fetch data directly.
    // We need a temporary instance of firestore to fetch data on the server.
    try {
        const { firestore } = initializeFirebase();
        if (!firestore) return null;
        const companyProfileRef = doc(firestore, "company_profile", "main");
        const docSnap = await getDoc(companyProfileRef);
        if (docSnap.exists()) {
            return docSnap.data() as CompanyProfile;
        }
        return null;
    } catch(e) {
        console.error("Could not fetch company profile on server", e);
        return null;
    }
}


export default async function LandingPage() {
  const companyProfile = await getCompanyProfile();

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <header className="px-4 lg:px-6 h-14 flex items-center">
        <Link href="#" className="flex items-center justify-center gap-2" prefetch={false}>
          {companyProfile?.logoUrl ? (
            <div className="relative h-8 w-8">
              <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover rounded-full" />
            </div>
          ) : (
            <MountainIcon className="h-6 w-6" />
          )}
          <span className="font-semibold">{companyProfile?.name || 'Adroit Admin'}</span>
        </Link>
        <nav className="ml-auto flex gap-4 sm:gap-6">
          <Button asChild>
            <Link href="/login">Login</Link>
          </Button>
        </nav>
      </header>
      <main className="flex-1">
        <section className="w-full py-12 md:py-24 lg:py-32 xl:py-48">
          <div className="container px-4 md:px-6">
            <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:gap-12 xl:grid-cols-[1fr_600px]">
               <div className="relative h-[310px] w-full lg:h-auto">
                    <Image
                        src="https://picsum.photos/seed/adroit-hero/1200/800"
                        alt="Hero"
                        data-ai-hint="business analytics"
                        fill
                        className="mx-auto aspect-video overflow-hidden rounded-xl object-cover object-center sm:w-full"
                    />
               </div>
              <div className="flex flex-col justify-center space-y-4">
                <div className="space-y-2">
                  <h1 className="text-3xl font-bold tracking-tighter sm:text-5xl xl:text-6xl/none">
                    Powerful Admin Panel for Your Business
                  </h1>
                  <p className="max-w-[600px] text-muted-foreground md:text-xl">
                    Manage users, track activity, and gain insights with our intuitive and powerful admin dashboard.
                  </p>
                </div>
                <div className="flex flex-col gap-2 min-[400px]:flex-row">
                  <Button asChild size="lg">
                    <Link href="/login">
                      Get Started
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="w-full py-12 md:py-24 lg:py-32 bg-muted">
          <div className="container px-4 md:px-6">
            <div className="flex flex-col items-center justify-center space-y-4 text-center">
              <div className="space-y-2">
                <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl">Features</h2>
                <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                  Everything you need to manage your application efficiently.
                </p>
              </div>
            </div>
            <div className="mx-auto grid max-w-5xl items-center gap-6 py-12 lg:grid-cols-3 lg:gap-12">
                <div className="grid gap-1 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
                        <BarChart className="h-8 w-8 text-primary" />
                    </div>
                    <h3 className="text-xl font-bold">Reporting</h3>
                    <p className="text-muted-foreground">
                    Generate and view detailed reports on customers and transactions.
                    </p>
                </div>
                <div className="grid gap-1 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
                        <Bot className="h-8 w-8 text-primary" />
                    </div>
                    <h3 className="text-xl font-bold">AI Powered</h3>
                    <p className="text-muted-foreground">
                    Leverage generative AI to gain insights and automate tasks.
                    </p>
                </div>
                <div className="grid gap-1 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-4">
                        <Zap className="h-8 w-8 text-primary" />
                    </div>
                    <h3 className="text-xl font-bold">Fast & Efficient</h3>
                    <p className="text-muted-foreground">
                    Built on Next.js for a lightning-fast and responsive experience.
                    </p>
                </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="flex flex-col gap-2 sm:flex-row py-6 w-full shrink-0 items-center px-4 md:px-6 border-t">
        <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} {companyProfile?.name || 'Adroit Admin'}. All rights reserved.</p>
        <nav className="sm:ml-auto flex gap-4 sm:gap-6">
          <Link href="#" className="text-xs hover:underline underline-offset-4" prefetch={false}>
            Terms of Service
          </Link>
          <Link href="#" className="text-xs hover:underline underline-offset-4" prefetch={false}>
            Privacy
          </Link>
        </nav>
      </footer>
    </div>
  );
}
