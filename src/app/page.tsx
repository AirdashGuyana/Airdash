

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ArrowRight, Workflow, ShieldCheck, TrendingUp, Facebook, Instagram, Twitter, Linkedin, Phone, Mail, Clock, MapPin, Code, MessageSquareQuote, User as UserIcon } from 'lucide-react';
import Image from 'next/image';
import { LandingHeader } from '@/components/landing-header';
import { doc, getDoc } from 'firebase/firestore';
import { LandingPageSettings, CompanyProfile } from '@/lib/types';
import { initializeFirebase } from '@/firebase/server-init';
import { LiveRates } from '@/components/live-rates';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';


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

async function getCompanyProfile() {
    try {
        const { firestore } = initializeFirebase();
        if (!firestore) return null;
        const profileRef = doc(firestore, "company_profile", "main");
        const docSnap = await getDoc(profileRef);
        if (docSnap.exists()) {
            return docSnap.data() as CompanyProfile;
        }
        return null;
    } catch (error) {
        console.error("Error fetching company profile on server:", error);
        return null;
    }
}


export default async function LandingPage() {
  const settings = await getLandingPageSettings();
  const companyProfile = await getCompanyProfile();
  const companyName = companyProfile?.name || 'Your Company';

  const heroHeading = settings?.heroHeading || "The Command Center for Your Operations";
  const heroDescription = settings?.heroDescription || `Our platform provides a powerful, intuitive, and AI-enhanced admin panel to streamline your business, from customer management to real-time analytics.`;
  const heroButtonText = settings?.heroButtonText || "Access Your Dashboard";
  const heroButtonLink = settings?.heroButtonLink || "/login";
  const heroImageUrl = settings?.heroImageUrl || "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?q=80&w=2070&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D";

  const aboutUsTagline = settings?.aboutUsTagline || "WHO WE ARE";
  const aboutUsHeading = settings?.aboutUsHeading || "Engineered for Excellence";
  const aboutUsDescription = settings?.aboutUsDescription || `We are a team of forward-thinkers dedicated to building robust and scalable solutions. Our platform is the culmination of our expertise in creating systems that not only solve problems but also drive growth and efficiency.`;
  const aboutUsImageUrl = settings?.aboutUsImageUrl || "https://images.unsplash.com/photo-1552664730-d307ca884978?q=80&w=2070&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D";
  
  const defaultFeatures = [
    { title: "Streamlined Workflow", description: "Manage customers, transactions, and users with a unified and intuitive interface.", icon: Workflow },
    { title: "Secure & Reliable", description: "Built on a robust and secure foundation to protect your data and ensure uptime.", icon: ShieldCheck },
    { title: "Data-Driven Insights", description: "Leverage real-time analytics and reporting to make informed business decisions.", icon: TrendingUp },
  ];

  const features = settings?.features && settings.features.length === 3 && settings.features.every(f => f.title && f.description) 
    ? settings.features.map((f, i) => ({ ...f, icon: defaultFeatures[i].icon })) 
    : defaultFeatures;

  const copyrightText = settings?.copyrightText || `© ${new Date().getFullYear()} ${companyName}. All rights reserved.`;
  const poweredByText = settings?.poweredByText;
  const poweredByLogoUrl = settings?.poweredByLogoUrl;
  const poweredByLink = settings?.poweredByLink;

  const socialLinks = [
    { name: 'Facebook', url: settings?.facebookUrl, icon: Facebook },
    { name: 'Instagram', url: settings?.instagramUrl, icon: Instagram },
    { name: 'Twitter', url: settings?.twitterUrl, icon: Twitter },
    { name: 'LinkedIn', url: settings?.linkedinUrl, icon: Linkedin },
  ].filter(link => link.url);


  return (
    <div className="flex flex-col min-h-dvh bg-background text-foreground">
      <LandingHeader />
      <main className="flex-1">
        
        {/* Hero Section */}
        <section className="relative w-full h-[80vh] min-h-[600px] flex items-center justify-center text-center overflow-hidden">
             <div className="absolute inset-0 z-0">
                <Image
                    src={heroImageUrl}
                    alt="Hero Background"
                    fill
                    className="object-cover"
                    priority
                    unoptimized
                    data-ai-hint="office team background"
                />
                 <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
                 <div className="absolute inset-0 bg-gradient-to-t from-background via-background/30 to-transparent" />
            </div>
            <div className="relative z-10 container px-4 md:px-6">
                <div className="flex flex-col items-center space-y-6">
                    <h1 className="text-4xl font-bold tracking-tighter sm:text-5xl md:text-6xl lg:text-7xl/none text-white drop-shadow-2xl">
                        {heroHeading}
                    </h1>
                    <p className="max-w-[700px] text-lg text-gray-200 md:text-xl drop-shadow-lg">
                        {heroDescription}
                    </p>
                    <div className="flex flex-col gap-4 min-[400px]:flex-row">
                        <Button asChild size="lg" className="bg-primary text-primary-foreground shadow-lg shadow-primary/20 transition-transform hover:scale-105">
                            <Link href={heroButtonLink}>
                               {heroButtonText} <ArrowRight className="ml-2 h-5 w-5" />
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>
        </section>

        {/* Live Rates Section */}
        <LiveRates />
        
        {/* About Section */}
         <section className="w-full py-12 md:py-24 lg:py-32 bg-card/50">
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

        {/* Features Section */}
        <section className="w-full py-12 md:py-24 lg:py-32">
          <div className="container px-4 md:px-6">
             <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
              <div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground">Key Features</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl">Why {companyName} is Different</h2>
              <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                Our platform is packed with features designed to give you complete control and insight.
              </p>
            </div>
            <div className="mx-auto grid items-start gap-8 sm:max-w-4xl sm:grid-cols-2 md:gap-12 lg:max-w-5xl lg:grid-cols-3">
              {features.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <div key={index} className="flex h-full flex-col items-start gap-4 rounded-lg bg-card p-6 shadow-sm transition-all hover:shadow-lg hover:-translate-y-1 border border-transparent hover:border-primary/50">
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

         {/* Testimonials Section */}
        {settings?.testimonials && settings.testimonials.length > 0 && (
          <section className="w-full py-12 md:py-24 lg:py-32 bg-card/50">
            <div className="container px-4 md:px-6">
              <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
                <div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground">Testimonials</div>
                <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl">What Our Clients Say</h2>
                <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                  Hear from businesses who have transformed their operations with our platform.
                </p>
              </div>
              <Carousel className="w-full max-w-4xl mx-auto" opts={{ loop: true }}>
                <CarouselContent>
                  {settings.testimonials.map((testimonial) => (
                    <CarouselItem key={testimonial.id}>
                      <Card className="border-none bg-transparent shadow-none">
                        <CardContent className="p-6 md:p-8 flex flex-col items-center text-center">
                          <MessageSquareQuote className="w-10 h-10 text-primary mb-4" />
                          <p className="text-lg md:text-xl font-medium text-foreground max-w-2xl">
                            "{testimonial.quote}"
                          </p>
                          <div className="mt-6 flex items-center gap-4">
                            <Avatar className="h-14 w-14">
                              <AvatarImage src={testimonial.avatarUrl} alt={testimonial.author} />
                              <AvatarFallback><UserIcon /></AvatarFallback>
                            </Avatar>
                            <div className="text-left">
                              <p className="font-semibold text-foreground">{testimonial.author}</p>
                              {testimonial.authorTitle && <p className="text-muted-foreground text-sm">{testimonial.authorTitle}</p>}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselPrevious className="left-[-50px] hidden sm:flex" />
                <CarouselNext className="right-[-50px] hidden sm:flex" />
              </Carousel>
            </div>
          </section>
        )}

        {/* Contact Us Section */}
        <section id="contact" className="w-full py-12 md:py-24 lg:py-32">
          <div className="container px-4 md:px-6">
            <div className="flex flex-col items-center justify-center space-y-4 text-center mb-12">
              <div className="inline-block rounded-lg bg-secondary px-3 py-1 text-sm font-semibold text-secondary-foreground">Contact Us</div>
              <h2 className="text-3xl font-bold tracking-tighter sm:text-5xl">Get in Touch</h2>
              <p className="max-w-[900px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed">
                We're here to help. Reach out to us through any of the channels below.
              </p>
            </div>
            <div className="mx-auto grid max-w-5xl items-start gap-8 md:grid-cols-2 lg:grid-cols-3 md:gap-12">
              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-8">
                {settings?.contactPersons && settings.contactPersons.map((person, index) => (
                   <div key={person.id || index} className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Phone className="h-6 w-6" />
                    </div>
                    <div className="grid gap-1">
                      <h3 className="text-lg font-bold">{person.name}</h3>
                      <p className="text-muted-foreground">{person.number}</p>
                      {person.location && <p className="text-sm text-muted-foreground flex items-center gap-1"><MapPin className="h-3 w-3"/> {person.location}</p>}
                    </div>
                  </div>
                ))}
                 {settings?.contactEmail && (
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Mail className="h-6 w-6" />
                    </div>
                    <div className="grid gap-1">
                      <h3 className="text-lg font-bold">Email Us</h3>
                      <p className="text-muted-foreground break-all">{settings.contactEmail}</p>
                    </div>
                  </div>
                )}
                {settings?.businessHours && (
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Clock className="h-6 w-6" />
                    </div>
                    <div className="grid gap-1">
                      <h3 className="text-lg font-bold">Business Hours</h3>
                      <p className="text-muted-foreground whitespace-pre-line">{settings.businessHours}</p>
                    </div>
                  </div>
                )}
              </div>
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-center md:text-left">Follow Us</h3>
                <div className="grid grid-cols-1 gap-4">
                  {socialLinks.map((link) => {
                    const Icon = link.icon;
                    return (
                      <a key={link.name} href={link.url || '#'} target="_blank" rel="noopener noreferrer">
                        <Card className="h-full flex items-center p-4 bg-card hover:bg-accent hover:border-primary/50 border border-transparent transition-all hover:-translate-y-1">
                          <Icon className="h-8 w-8 text-primary" />
                          <p className="text-sm font-medium text-foreground ml-4">{link.name}</p>
                        </Card>
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>
            {(settings?.developerName || settings?.developerLink) && (
              <>
              <Separator className="my-12" />
               <div className="w-full max-w-5xl mx-auto">
                  <Card className="bg-gradient-to-br from-card to-secondary/50">
                      <CardContent className="p-6">
                          <div className="flex flex-col sm:flex-row items-center gap-6">
                              {settings.developerLogoUrl && (
                              <a href={settings.developerLink || '#'} target="_blank" rel="noopener noreferrer" className="shrink-0">
                                  <div className="relative h-20 w-20 rounded-full overflow-hidden border-2 border-primary/50 group-hover:scale-105 transition-transform">
                                      <Image src={settings.developerLogoUrl} alt="Developer Logo" fill className="object-cover" />
                                  </div>
                              </a>
                              )}
                              <div className="flex-1 text-center sm:text-left">
                                  <h4 className="font-semibold text-lg text-muted-foreground">Built by</h4>
                                  <p className="text-2xl font-bold">{settings.developerName}</p>
                                  {settings.developerLink && (
                                    <a href={settings.developerLink} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline underline-offset-4 inline-flex items-center gap-1">
                                          View Portfolio <ArrowRight className="h-3 w-3" />
                                    </a>
                                  )}
                              </div>
                              <div className="flex flex-col gap-2 text-sm text-center sm:text-left">
                                {settings.developerPhone && (
                                    <div className="flex items-center gap-2">
                                        <Phone className="h-4 w-4 text-muted-foreground"/>
                                        <a href={`tel:${settings.developerPhone}`} className="text-foreground hover:underline">{settings.developerPhone}</a>
                                    </div>
                                )}
                                {settings.developerEmail && (
                                    <div className="flex items-center gap-2">
                                        <Mail className="h-4 w-4 text-muted-foreground"/>
                                        <a href={`mailto:${settings.developerEmail}`} className="text-foreground hover:underline">{settings.developerEmail}</a>
                                    </div>
                                )}
                              </div>
                          </div>
                      </CardContent>
                  </Card>
              </div>
              </>
            )}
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
