

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MountainIcon, Bot, Zap, BarChart } from 'lucide-react';
import Image from 'next/image';
import { LandingHeader } from '@/components/landing-header';
import { doc } from 'firebase/firestore';
import { LandingPageSettings } from '@/lib/types';
import { initializeFirebase } from '@/firebase/server-init';
import { getDoc } from 'firebase/firestore';


// This function can now run on the server because it uses a server-side Firebase instance.
async function getLandingPageSettings() {
    try {
        const { firestore } = initializeFirebase();
        if (!firestore) return null;
        const settingsRef = doc(firestore, "landing_page_settings", "main");
        const docSnap = await getDoc(settingsRef);
        if (docSnap.exists()) {
            return docSnap.data() as LandingPageSettings;
        }
        return null;
    } catch (error) {
        console.error("Error fetching landing page settings on server:", error);
        // In a real-world scenario, you might want to log this error to a monitoring service
        return null;
    }
}


export default async function LandingPage() {
  const settings = await getLandingPageSettings();

  const heroHeading = settings?.heroHeading || "Powerful Admin Panel for Your Business";
  const heroDescription = settings?.heroDescription || "Manage users, track activity, and gain insights with our intuitive and powerful admin dashboard.";
  const heroButtonText = settings?.heroButtonText || "Get Started";
  const heroButtonLink = settings?.heroButtonLink || "/login";
  const heroImageUrl = settings?.heroImageUrl || "https://picsum.photos/seed/adroit-hero/1800/1200";


  return (
    <div className="flex flex-col min-h-screen bg-background">
      <LandingHeader />
      <main className="flex-1">
        <section className="relative w-full h-[60vh] min-h-[400px] flex items-center justify-center text-center text-white">
            <Image
                src={heroImageUrl}
                alt="Hero Banner"
                fill
                className="object-cover"
                data-ai-hint="business analytics"
            />
            <div className="absolute inset-0 bg-black/50" />
            <div className="relative container px-4 md:px-6 z-10">
                <div className="flex flex-col items-center space-y-4">
                    <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl lg:text-7xl/none">
                        {heroHeading}
                    </h1>
                    <p className="max-w-[700px] text-lg text-gray-200 md:text-xl">
                        {heroDescription}
                    </p>
                    <div className="flex flex-col gap-2 min-[400px]:flex-row">
                        <Button asChild size="lg">
                            <Link href={heroButtonLink}>
                            {heroButtonText}
                            </Link>
                        </Button>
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
            <div className="mx-auto grid max-w-5xl items-start gap-8 py-12 sm:grid-cols-1 md:grid-cols-3 lg:gap-12">
                <div className="grid gap-4 text-center md:text-left">
                    <div className="mx-auto md:mx-0 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-2">
                        <BarChart className="h-8 w-8 text-primary" />
                    </div>
                    <h3 className="text-xl font-bold">Reporting</h3>
                    <p className="text-muted-foreground">
                    Generate and view detailed reports on customers and transactions.
                    </p>
                </div>
                <div className="grid gap-4 text-center md:text-left">
                    <div className="mx-auto md:mx-0 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-2">
                        <Bot className="h-8 w-8 text-primary" />
                    </div>
                    <h3 className="text-xl font-bold">AI Powered</h3>
                    <p className="text-muted-foreground">
                    Leverage generative AI to gain insights and automate tasks.
                    </p>
                </div>
                <div className="grid gap-4 text-center md:text-left">
                    <div className="mx-auto md:mx-0 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mb-2">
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
        <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} Adroit Admin. All rights reserved.</p>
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
