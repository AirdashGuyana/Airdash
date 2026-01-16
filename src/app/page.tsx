

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ArrowRight, Workflow, ShieldCheck, TrendingUp } from 'lucide-react';
import Image from 'next/image';
import { LandingHeader } from '@/components/landing-header';
import { doc } from 'firebase/firestore';
import { LandingPageSettings } from '@/lib/types';
import { initializeFirebase } from '@/firebase/server-init';
import { getDoc } from 'firebase/firestore';
import { LiveRates } from '@/components/live-rates';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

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
        return null;
    }
}


export default async function LandingPage() {
  const settings = await getLandingPageSettings();

  const heroHeading = settings?.heroHeading || "The Command Center for Your Operations";
  const heroDescription = settings?.heroDescription || "Adroit provides a powerful, intuitive, and AI-enhanced admin panel to streamline your business, from customer management to real-time analytics.";
  const heroButtonText = settings?.heroButtonText || "Access Your Dashboard";
  const heroButtonLink = settings?.heroButtonLink || "/login";
  const heroImageUrl = settings?.heroImageUrl || "https://picsum.photos/seed/adroit-hero/1200/600";

  const aboutUsTagline = settings?.aboutUsTagline || "WHO WE ARE";
  const aboutUsHeading = settings?.aboutUsHeading || "Engineered for Excellence";
  const aboutUsDescription = settings?.aboutUsDescription || "We are a team of forward-thinkers dedicated to building robust and scalable solutions. Adroit is the culmination of our expertise in creating systems that not only solve problems but also drive growth and efficiency.";
  const aboutUsImageUrl = settings?.aboutUsImageUrl || "https://picsum.photos/seed/adroit-team/600/600";
  
  const defaultFeatures = [
    { title: "Streamlined Workflow", description: "Manage customers, transactions, and users with a unified and intuitive interface.", icon: Workflow },
    { title: "Secure & Reliable", description: "Built on a robust and secure foundation to protect your data and ensure uptime.", icon: ShieldCheck },
    { title: "Data-Driven Insights", description: "Leverage real-time analytics and reporting to make informed business decisions.", icon: TrendingUp },
  ];

  const features = settings?.features && settings.features.length === 3 && settings.features.every(f => f.title && f.description) 
    ? settings.features.map((f, i) => ({ ...f, icon: defaultFeatures[i].icon })) 
    : defaultFeatures;

  const copyrightText = settings?.copyrightText || `© ${new Date().getFullYear()} Adroit Admin. All rights reserved.`;
  const poweredByText = settings?.poweredByText;
  const poweredByLogoUrl = settings?.poweredByLogoUrl;
  const poweredByLink = settings?.poweredByLink;


  return (
    <div className="flex flex-col min-h-dvh bg-background text-foreground">
      <LandingHeader />
      <main className="flex-1">
        
        {/* Hero Section */}
        <section className="relative w-full pt-24 pb-12 md:pt-32 md:pb-20 lg:pt-40 lg:pb-24">
           <div className="absolute top-0 left-0 -z-10 h-full w-full bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,119,198,0.3),rgba(255,255,255,0))]"></div>
            <div className="container px-4 md:px-6">
                <div className="flex flex-col items-center space-y-6 text-center">
                    <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl lg:text-7xl/none bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                        {heroHeading}
                    </h1>
                    <p className="max-w-[700px] text-lg text-muted-foreground md:text-xl">
                        {heroDescription}
                    </p>
                    <div className="flex flex-col gap-4 min-[400px]:flex-row">
                        <Button asChild size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20 transition-transform hover:scale-105">
                            <Link href={heroButtonLink}>
                               {heroButtonText} <ArrowRight className="ml-2 h-5 w-5" />
                            </Link>
                        </Button>
                    </div>
                </div>
                 <div className="relative mt-12 md:mt-20 lg:mt-24 mx-auto max-w-5xl">
                    <div className="relative rounded-xl border border-border/20 shadow-2xl shadow-primary/10">
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent rounded-xl"></div>
                        <Image
                            src={heroImageUrl}
                            alt="Adroit Dashboard Preview"
                            width={1200}
                            height={675}
                            className="rounded-xl object-cover"
                            priority
                            data-ai-hint="dashboard analytics"
                        />
                    </div>
                </div>
            </div>
        </section>

        {/* Live Rates Section */}
        <LiveRates />
        
        {/* Features Section */}
        <section className="w-full py-12 md:py-24 lg:py-32">
          <div className="container px-4 md:px-6">
             <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
              <div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground">Key Features</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl">Why Adroit is Different</h2>
              <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                Our platform is packed with features designed to give you complete control and insight.
              </p>
            </div>
            <div className="mx-auto grid items-start gap-8 sm:max-w-4xl sm:grid-cols-2 md:gap-12 lg:max-w-5xl lg:grid-cols-3">
              {features.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <div key={index} className="flex h-full flex-col items-start gap-4 rounded-lg bg-card p-6 shadow-sm transition-all hover:shadow-primary/20 hover:-translate-y-1">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Icon className="h-6 w-6" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-xl font-bold">{feature.title}</h3>
                        <p className="text-muted-foreground">{feature.description}</p>
                      </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>
        
        {/* About Section */}
         <section className="w-full py-12 md:py-24 lg:py-32 bg-secondary/30">
          <div className="container grid items-center gap-10 px-4 md:px-6 lg:grid-cols-2 lg:gap-16">
            <div className="space-y-4">
              <div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground">{aboutUsTagline}</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl">{aboutUsHeading}</h2>
              <p className="max-w-[600px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                {aboutUsDescription}
              </p>
            </div>
             <div className="relative aspect-square w-full max-w-md mx-auto">
              <Image
                src={aboutUsImageUrl}
                alt="About Us"
                fill
                className="rounded-xl object-cover shadow-2xl"
                data-ai-hint="teamwork collaboration"
              />
            </div>
          </div>
        </section>

      </main>
      <footer className="flex flex-col gap-4 py-6 w-full shrink-0 items-center px-4 md:px-6 border-t">
        <p className="text-xs text-muted-foreground text-center sm:text-left">{copyrightText}</p>
        <nav className="sm:ml-auto flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
          {poweredByLogoUrl && (
            <Link href={poweredByLink || '#'} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary">
              {poweredByText && <span>{poweredByText}</span>}
              <div className="relative h-6 w-24">
                <Image src={poweredByLogoUrl} alt="Powered by logo" fill className="object-contain" />
              </div>
            </Link>
          )}
          <div className="flex gap-4">
            <Link href="#" className="text-xs hover:underline underline-offset-4 text-muted-foreground hover:text-foreground" prefetch={false}>
                Terms of Service
            </Link>
            <Link href="#" className="text-xs hover:underline underline-offset-4 text-muted-foreground hover:text-foreground" prefetch={false}>
                Privacy
            </Link>
          </div>
        </nav>
      </footer>
    </div>
  );
}
