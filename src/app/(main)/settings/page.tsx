


'use client';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useFirestore, useUser, useMemoFirebase } from "@/firebase";
import { Loader2, Save, Upload, PlusCircle, Trash2, User as UserIcon } from "lucide-react";
import { z } from "zod";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { collection, query, where, doc, updateDoc, setDoc } from "firebase/firestore";
import { useEffect, useState, useRef } from "react";
import type { User as AppUser, CompanyProfile, LandingPageSettings } from "@/lib/types";
import { useDoc } from "@/firebase/firestore/use-doc";
import { useCollection } from "@/firebase/firestore/use-collection";
import { Skeleton } from "@/components/ui/skeleton";
import Image from "next/image";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const updatePinSchema = z.object({
    currentPin: z.string().length(4, "Must be 4 digits").regex(/^\d{4}$/),
    newPin: z.string().length(4, "Must be 4 digits").regex(/^\d{4}$/),
    confirmPin: z.string().length(4, "Must be 4 digits").regex(/^\d{4}$/),
}).refine((data) => data.newPin === data.confirmPin, {
    message: "New PINs do not match.",
    path: ["confirmPin"],
});

const companyProfileSchema = z.object({
  name: z.string().min(1, "Company name is required."),
  address: z.string().min(1, "Address is required."),
  phone: z.string().min(1, "Phone number is required."),
  logoUrl: z.string().optional(),
});

const landingPageSettingsSchema = z.object({
  heroHeading: z.string().optional(),
  heroDescription: z.string().optional(),
  heroButtonText: z.string().optional(),
  heroButtonLink: z.string().optional(),
  heroImageUrl: z.string().optional(),
  aboutUsTagline: z.string().optional(),
  aboutUsHeading: z.string().optional(),
  aboutUsDescription: z.string().optional(),
  aboutUsImageUrl: z.string().optional(),
  features: z.array(z.object({
    title: z.string().optional(),
    description: z.string().optional(),
  })).optional(),
  testimonials: z.array(z.object({
    id: z.string(),
    quote: z.string().min(1, "Quote is required."),
    author: z.string().min(1, "Author is required."),
    authorTitle: z.string().optional(),
    avatarUrl: z.string().optional(),
  })).optional(),
  copyrightText: z.string().optional(),
  poweredByText: z.string().optional(),
  poweredByLogoUrl: z.string().optional(),
  poweredByLink: z.string().optional(),
  contactPersons: z.array(z.object({
    id: z.string(),
    name: z.string().min(1, "Name is required"),
    number: z.string().min(1, "Number is required"),
    location: z.string().optional(),
  })).optional(),
  contactEmail: z.string().email({ message: "Please enter a valid email." }).optional().or(z.literal('')),
  businessHours: z.string().optional(),
  facebookUrl: z.string().url().optional().or(z.literal('')),
  instagramUrl: z.string().url().optional().or(z.literal('')),
  twitterUrl: z.string().url().optional().or(z.literal('')),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
  developerName: z.string().optional(),
  developerLink: z.string().url().optional().or(z.literal('')),
  developerLogoUrl: z.string().optional(),
  developerEmail: z.string().email({ message: "Please enter a valid email." }).optional().or(z.literal('')),
  developerPhone: z.string().optional(),
});

const defaultLandingPageSettings: z.infer<typeof landingPageSettingsSchema> = {
    heroHeading: "",
    heroDescription: "",
    heroButtonText: "",
    heroButtonLink: "",
    heroImageUrl: "",
    aboutUsTagline: "",
    aboutUsHeading: "",
    aboutUsDescription: "",
    aboutUsImageUrl: "",
    features: [ { title: "", description: ""}, { title: "", description: ""}, { title: "", description: ""},],
    testimonials: [],
    copyrightText: "",
    poweredByText: "",
    poweredByLogoUrl: "",
    poweredByLink: "",
    contactPersons: [],
    contactEmail: "",
    businessHours: "",
    facebookUrl: "",
    instagramUrl: "",
    twitterUrl: "",
    linkedinUrl: "",
    developerName: "",
    developerLink: "",
    developerLogoUrl: "",
    developerEmail: "",
    developerPhone: "",
};


function LandingPageSettingsForm() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, "landing_page_settings", "main") : null, [firestore]);
    const { data: settings, isLoading } = useDoc<LandingPageSettings>(settingsRef);

    const [heroImagePreview, setHeroImagePreview] = useState<string | null>(null);
    const [aboutUsImagePreview, setAboutUsImagePreview] = useState<string | null>(null);
    const [poweredByLogoPreview, setPoweredByLogoPreview] = useState<string | null>(null);
    const [developerLogoPreview, setDeveloperLogoPreview] = useState<string | null>(null);
    const [testimonialAvatarPreviews, setTestimonialAvatarPreviews] = useState<Record<string, string | null>>({});

    const heroFileInputRef = useRef<HTMLInputElement>(null);
    const aboutUsFileInputRef = useRef<HTMLInputElement>(null);
    const poweredByLogoInputRef = useRef<HTMLInputElement>(null);
    const developerLogoInputRef = useRef<HTMLInputElement>(null);
    const testimonialAvatarInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

    const form = useForm<z.infer<typeof landingPageSettingsSchema>>({
        resolver: zodResolver(landingPageSettingsSchema),
        defaultValues: defaultLandingPageSettings,
    });

    const { fields: contactPersonFields, append: appendContact, remove: removeContact } = useFieldArray({
        control: form.control,
        name: "contactPersons",
    });

    const { fields: testimonialFields, append: appendTestimonial, remove: removeTestimonial } = useFieldArray({
        control: form.control,
        name: "testimonials",
    });

    useEffect(() => {
        if (settings) {
            const initialData = { ...defaultLandingPageSettings, ...settings };
            form.reset(initialData);

            if (settings.heroImageUrl) setHeroImagePreview(settings.heroImageUrl);
            if (settings.aboutUsImageUrl) setAboutUsImagePreview(settings.aboutUsImageUrl);
            if (settings.poweredByLogoUrl) setPoweredByLogoPreview(settings.poweredByLogoUrl);
            if (settings.developerLogoUrl) setDeveloperLogoPreview(settings.developerLogoUrl);
            if (settings.testimonials) {
                const previews: Record<string, string | null> = {};
                settings.testimonials.forEach(t => {
                    if (t.avatarUrl) {
                        previews[t.id] = t.avatarUrl;
                    }
                });
                setTestimonialAvatarPreviews(previews);
            }
        }
    }, [settings, form]);
    
    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>, imageType: 'hero' | 'about' | 'poweredBy' | 'developer' | 'testimonial', testimonialId?: string) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onloadend = () => {
            const result = reader.result as string;
            if (imageType === 'hero') setHeroImagePreview(result);
            else if (imageType === 'about') setAboutUsImagePreview(result);
            else if (imageType === 'poweredBy') setPoweredByLogoPreview(result);
            else if (imageType === 'developer') setDeveloperLogoPreview(result);
            else if (imageType === 'testimonial' && testimonialId) {
                setTestimonialAvatarPreviews(prev => ({ ...prev, [testimonialId]: result }));
            }
        };
        reader.readAsDataURL(file);

        handleUpload(file, imageType, testimonialId);
    };

    const handleUpload = async (file: File, imageType: 'hero' | 'about' | 'poweredBy' | 'developer' | 'testimonial', testimonialId?: string) => {
        setIsSubmitting(true);
        let endpoint = '/api/upload-id';
        
        switch (imageType) {
            case 'hero': endpoint = '/api/upload-banner'; break;
            case 'about': endpoint = '/api/upload-id'; break;
            case 'poweredBy':
            case 'developer': endpoint = '/api/upload-logo'; break;
            case 'testimonial': endpoint = '/api/upload-avatar'; break;
        }

        try {
            const formData = new FormData();
            formData.append('file', file);
            const response = await fetch(endpoint, { method: 'POST', body: formData });
            if (!response.ok) throw new Error('Failed to upload image.');
            const { publicUrl } = await response.json();
            
            if (imageType === 'hero') { form.setValue('heroImageUrl', publicUrl); setHeroImagePreview(publicUrl); }
            else if (imageType === 'about') { form.setValue('aboutUsImageUrl', publicUrl); setAboutUsImagePreview(publicUrl); }
            else if (imageType === 'poweredBy') { form.setValue('poweredByLogoUrl', publicUrl); setPoweredByLogoPreview(publicUrl); }
            else if (imageType === 'developer') { form.setValue('developerLogoUrl', publicUrl); setDeveloperLogoPreview(publicUrl); }
            else if (imageType === 'testimonial' && testimonialId) {
                const testimonialIndex = form.getValues('testimonials')?.findIndex(t => t.id === testimonialId);
                if (testimonialIndex !== undefined && testimonialIndex > -1) {
                    form.setValue(`testimonials.${testimonialIndex}.avatarUrl`, publicUrl);
                }
                 setTestimonialAvatarPreviews(prev => ({ ...prev, [testimonialId]: publicUrl }));
            }

            toast({ title: 'Success', description: `Image uploaded successfully.` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
             if (imageType === 'hero') setHeroImagePreview(settings?.heroImageUrl || null);
            else if (imageType === 'about') setAboutUsImagePreview(settings?.aboutUsImageUrl || null);
            else if (imageType === 'poweredBy') setPoweredByLogoPreview(settings?.poweredByLogoUrl || null);
            else if (imageType === 'developer') setDeveloperLogoPreview(settings?.developerLogoUrl || null);
        } finally {
            setIsSubmitting(false);
        }
    };
    
    async function onSubmit(values: z.infer<typeof landingPageSettingsSchema>) {
        if (!firestore || !settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, { id: 'main', ...values }, { merge: true });
            toast({ title: "Landing Page Updated", description: "Your site content has been saved." });
        } catch (error) {
            console.error("Error updating landing page settings:", error);
            toast({ variant: "destructive", title: "Update Failed", description: "Could not save landing page settings." });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) {
        return (
             <Card>
                <CardHeader>
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-4 w-72" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-24 w-full" />
                </CardContent>
                <CardFooter>
                    <Skeleton className="h-10 w-32" />
                </CardFooter>
            </Card>
        )
    }

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader>
                        <CardTitle>Landing Page Settings</CardTitle>
                        <CardDescription>Update the content for your public-facing landing page.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-4 p-4 border rounded-lg">
                            <h3 className="text-lg font-medium">Hero Section</h3>
                            <FormField
                                control={form.control}
                                name="heroHeading"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Hero Heading</FormLabel>
                                        <FormControl><Input placeholder="Powerful Admin Panel" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="heroDescription"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Hero Description</FormLabel>
                                        <FormControl><Textarea placeholder="Manage users, track activity..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="heroButtonText"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Hero Button Text</FormLabel>
                                            <FormControl><Input placeholder="Get Started" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="heroButtonLink"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Hero Button Link</FormLabel>
                                            <FormControl><Input placeholder="/login" {...field} /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <div className="space-y-2">
                                <FormLabel>Hero Banner Image</FormLabel>
                                {heroImagePreview && (
                                    <div className="relative aspect-video w-full max-w-md rounded-md border p-1">
                                        <Image src={heroImagePreview} alt="Hero banner preview" fill className="rounded-md object-cover" unoptimized />
                                    </div>
                                )}
                                <div className="flex items-center gap-4">
                                    <Input type="file" ref={heroFileInputRef} onChange={(e) => handleFileSelect(e, 'hero')} className="hidden" accept="image/*" />
                                    <Button type="button" variant="outline" onClick={() => heroFileInputRef.current?.click()} disabled={isSubmitting}>
                                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                        {heroImagePreview ? 'Update Banner' : 'Upload Banner'}
                                    </Button>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg">
                            <h3 className="text-lg font-medium">About Us Section</h3>
                             <FormField
                                control={form.control}
                                name="aboutUsTagline"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>About Us Tagline</FormLabel>
                                        <FormControl><Input placeholder="About Us" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="aboutUsHeading"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>About Us Heading</FormLabel>
                                        <FormControl><Input placeholder="Pioneering Efficiency" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="aboutUsDescription"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>About Us Description</FormLabel>
                                        <FormControl><Textarea placeholder="We are dedicated to building solutions..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="space-y-2">
                                <FormLabel>About Us Image</FormLabel>
                                {aboutUsImagePreview && (
                                    <div className="relative aspect-square w-full max-w-sm rounded-md border p-1">
                                        <Image src={aboutUsImagePreview} alt="About Us preview" fill className="rounded-md object-cover" />
                                    </div>
                                )}
                                <div className="flex items-center gap-4">
                                    <Input type="file" ref={aboutUsFileInputRef} onChange={(e) => handleFileSelect(e, 'about')} className="hidden" accept="image/*" />
                                    <Button type="button" variant="outline" onClick={() => aboutUsFileInputRef.current?.click()} disabled={isSubmitting}>
                                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                        {aboutUsImagePreview ? 'Update Image' : 'Upload Image'}
                                    </Button>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg">
                            <h3 className="text-lg font-medium">Features Section</h3>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                {[0, 1, 2].map((index) => (
                                    <div key={index} className="space-y-4 p-4 border rounded-lg">
                                        <h4 className="font-semibold">Feature {index + 1}</h4>
                                        <FormField
                                            control={form.control}
                                            name={`features.${index}.title`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Title</FormLabel>
                                                    <FormControl><Input placeholder={`Feature ${index + 1} Title`} {...field} /></FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={`features.${index}.description`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Description</FormLabel>
                                                    <FormControl><Textarea placeholder={`Description for feature ${index + 1}`} {...field} /></FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                        
                         <div className="space-y-4 p-4 border rounded-lg">
                            <h3 className="text-lg font-medium">Testimonials Section</h3>
                            <div className="space-y-4">
                                {testimonialFields.map((item, index) => (
                                <div key={item.id} className="p-4 border rounded-md space-y-4 relative">
                                    <h4 className="font-semibold">Testimonial #{index + 1}</h4>
                                    <div className="flex items-start gap-4">
                                        <div className="space-y-2">
                                            <FormLabel>Avatar</FormLabel>
                                            <Avatar className="h-24 w-24">
                                                <AvatarImage src={testimonialAvatarPreviews[item.id] || item.avatarUrl} alt={item.author} />
                                                <AvatarFallback><UserIcon /></AvatarFallback>
                                            </Avatar>
                                            <Input type="file" ref={(el) => testimonialAvatarInputRefs.current[item.id] = el} onChange={(e) => handleFileSelect(e, 'testimonial', item.id)} className="hidden" accept="image/*" />
                                            <Button type="button" variant="outline" size="sm" onClick={() => testimonialAvatarInputRefs.current[item.id]?.click()} disabled={isSubmitting}>
                                               <Upload className="mr-2 h-4 w-4" /> Upload
                                            </Button>
                                        </div>
                                        <div className="flex-1 space-y-4">
                                            <FormField control={form.control} name={`testimonials.${index}.quote`} render={({ field }) => (
                                                <FormItem><FormLabel>Quote</FormLabel><FormControl><Textarea placeholder="This service is amazing..." {...field} /></FormControl><FormMessage /></FormItem>
                                            )}/>
                                            <div className="grid grid-cols-2 gap-4">
                                                 <FormField control={form.control} name={`testimonials.${index}.author`} render={({ field }) => (
                                                    <FormItem><FormLabel>Author</FormLabel><FormControl><Input placeholder="John Doe" {...field} /></FormControl><FormMessage /></FormItem>
                                                )}/>
                                                 <FormField control={form.control} name={`testimonials.${index}.authorTitle`} render={({ field }) => (
                                                    <FormItem><FormLabel>Author's Title</FormLabel><FormControl><Input placeholder="CEO, Example Inc." {...field} /></FormControl><FormMessage /></FormItem>
                                                )}/>
                                            </div>
                                        </div>
                                    </div>
                                    <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2" onClick={() => removeTestimonial(index)}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                                ))}
                                <Button type="button" variant="outline" size="sm" onClick={() => appendTestimonial({ id: crypto.randomUUID(), quote: "", author: "", authorTitle: "", avatarUrl: "" })}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Testimonial
                                </Button>
                            </div>
                        </div>

                        <div className="space-y-4 p-4 border rounded-lg">
                            <h3 className="text-lg font-medium">Contact Section</h3>
                             <div className="space-y-4">
                                {contactPersonFields.map((item, index) => (
                                <div key={item.id} className="p-4 border rounded-md space-y-4 relative">
                                    <h4 className="font-semibold">Contact Person #{index + 1}</h4>
                                    <FormField
                                    control={form.control}
                                    name={`contactPersons.${index}.name`}
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Name</FormLabel>
                                        <FormControl><Input placeholder="e.g., John Doe" {...field} /></FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                    />
                                    <FormField
                                    control={form.control}
                                    name={`contactPersons.${index}.number`}
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Number</FormLabel>
                                        <FormControl><Input placeholder="e.g., +1 555-1234" {...field} /></FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                    />
                                    <FormField
                                    control={form.control}
                                    name={`contactPersons.${index}.location`}
                                    render={({ field }) => (
                                        <FormItem>
                                        <FormLabel>Location / Branch</FormLabel>
                                        <FormControl><Input placeholder="e.g., Headquarters" {...field} /></FormControl>
                                        <FormMessage />
                                        </FormItem>
                                    )}
                                    />
                                    <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2" onClick={() => removeContact(index)}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                                ))}
                                <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => appendContact({ id: crypto.randomUUID(), name: "", number: "", location: "" })}
                                >
                                <PlusCircle className="mr-2 h-4 w-4" />
                                Add Contact Person
                                </Button>
                            </div>
                            <Separator className="my-4" />
                           <FormField
                              control={form.control}
                              name="contactEmail"
                              render={({ field }) => (
                                  <FormItem>
                                      <FormLabel>General Contact Email</FormLabel>
                                      <FormControl><Input placeholder="e.g. contact@yourcompany.com" {...field} /></FormControl>
                                      <FormMessage />
                                  </FormItem>
                              )}
                          />
                           <FormField
                              control={form.control}
                              name="businessHours"
                              render={({ field }) => (
                                  <FormItem>
                                      <FormLabel>Business Hours</FormLabel>
                                      <FormControl><Textarea placeholder="e.g. Monday - Friday, 9am - 5pm" {...field} /></FormControl>
                                      <FormMessage />
                                  </FormItem>
                              )}
                          />
                          <Separator className="my-4" />
                          <h4 className="text-md font-medium">Social Media Links</h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <FormField control={form.control} name="facebookUrl" render={({ field }) => ( <FormItem> <FormLabel>Facebook URL</FormLabel> <FormControl><Input placeholder="https://facebook.com/..." {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                              <FormField control={form.control} name="instagramUrl" render={({ field }) => ( <FormItem> <FormLabel>Instagram URL</FormLabel> <FormControl><Input placeholder="https://instagram.com/..." {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                              <FormField control={form.control} name="twitterUrl" render={({ field }) => ( <FormItem> <FormLabel>Twitter (X) URL</FormLabel> <FormControl><Input placeholder="https://twitter.com/..." {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                              <FormField control={form.control} name="linkedinUrl" render={({ field }) => ( <FormItem> <FormLabel>LinkedIn URL</FormLabel> <FormControl><Input placeholder="https://linkedin.com/in/..." {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                          </div>
                        </div>
                        
                        <div className="space-y-4 p-4 border rounded-lg">
                            <h3 className="text-lg font-medium">Footer Settings</h3>
                             <FormField
                                control={form.control}
                                name="copyrightText"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Copyright Text</FormLabel>
                                        <FormControl><Input placeholder={`© ${new Date().getFullYear()} Your Company. All rights reserved.`} {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="poweredByText"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Powered By Text</FormLabel>
                                        <FormControl><Input placeholder="Powered By" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="poweredByLink"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Powered By Link</FormLabel>
                                        <FormControl><Input placeholder="https://example.com" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             <div className="space-y-2">
                                <FormLabel>Powered By Logo</FormLabel>
                                {poweredByLogoPreview && (
                                    <div className="relative w-32 h-16 rounded-md border p-1 bg-muted">
                                        <Image src={poweredByLogoPreview} alt="Powered by logo preview" fill className="rounded-md object-contain" />
                                    </div>
                                )}
                                <div className="flex items-center gap-4">
                                    <Input type="file" ref={poweredByLogoInputRef} onChange={(e) => handleFileSelect(e, 'poweredBy')} className="hidden" accept="image/*" />
                                    <Button type="button" variant="outline" onClick={() => poweredByLogoInputRef.current?.click()} disabled={isSubmitting}>
                                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                        {poweredByLogoPreview ? 'Update Logo' : 'Upload Logo'}
                                    </Button>
                                </div>
                            </div>
                            <Separator />
                            <h4 className="text-md font-medium">Developer Credit</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField control={form.control} name="developerName" render={({ field }) => ( <FormItem> <FormLabel>Developer Name</FormLabel> <FormControl><Input placeholder="Developer Name" {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                                <FormField control={form.control} name="developerPhone" render={({ field }) => ( <FormItem> <FormLabel>Developer Phone</FormLabel> <FormControl><Input placeholder="+1 234 567 890" {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                                <FormField control={form.control} name="developerEmail" render={({ field }) => ( <FormItem className="md:col-span-2"> <FormLabel>Developer Email</FormLabel> <FormControl><Input placeholder="dev@example.com" {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                                <FormField control={form.control} name="developerLink" render={({ field }) => ( <FormItem className="md:col-span-2"> <FormLabel>Developer Link</FormLabel> <FormControl><Input placeholder="https://developer.com" {...field} /></FormControl> <FormMessage /> </FormItem> )}/>
                            </div>
                            <div className="space-y-2">
                                <FormLabel>Developer Logo</FormLabel>
                                {developerLogoPreview && (
                                    <div className="relative w-32 h-16 rounded-md border p-1 bg-muted">
                                        <Image src={developerLogoPreview} alt="Developer logo preview" fill className="rounded-md object-contain" />
                                    </div>
                                )}
                                <div className="flex items-center gap-4">
                                    <Input type="file" ref={developerLogoInputRef} onChange={(e) => handleFileSelect(e, 'developer')} className="hidden" accept="image/*" />
                                    <Button type="button" variant="outline" onClick={() => developerLogoInputRef.current?.click()} disabled={isSubmitting}>
                                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                        {developerLogoPreview ? 'Update Logo' : 'Upload Logo'}
                                    </Button>
                                </div>
                            </div>
                        </div>

                    </CardContent>
                    <CardFooter>
                        <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save Site Settings
                        </Button>
                    </CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function CompanySettingsForm() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
    const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const form = useForm<z.infer<typeof companyProfileSchema>>({
        resolver: zodResolver(companyProfileSchema),
        defaultValues: { name: "", address: "", phone: "", logoUrl: "" },
    });

    useEffect(() => {
        if (companyProfile) {
            form.reset(companyProfile);
            if (companyProfile.logoUrl) {
                setLogoPreview(companyProfile.logoUrl);
            }
        }
    }, [companyProfile, form]);
    
    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onloadend = () => {
            setLogoPreview(reader.result as string);
        };
        reader.readAsDataURL(file);

        handleUpload(file);
    };

    const handleUpload = async (file: File) => {
        setIsSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const response = await fetch('/api/upload-logo', { method: 'POST', body: formData });
            if (!response.ok) throw new Error('Failed to upload.');
            const { publicUrl } = await response.json();
            form.setValue('logoUrl', publicUrl);
            setLogoPreview(publicUrl); // Ensure preview is the final URL
            toast({ title: 'Success', description: 'Logo uploaded.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
            setLogoPreview(companyProfile?.logoUrl || null); // Revert on failure
        } finally {
            setIsSubmitting(false);
        }
    };
    
    async function onSubmit(values: z.infer<typeof companyProfileSchema>) {
        if (!firestore || !companyProfileRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(companyProfileRef, { id: 'main', ...values }, { merge: true });
            toast({ title: "Company Profile Updated", description: "Your company information has been saved." });
        } catch (error) {
            console.error("Error updating company profile:", error);
            toast({ variant: "destructive", title: "Update Failed", description: "Could not save company profile." });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isProfileLoading) {
        return (
             <Card>
                <CardHeader>
                    <Skeleton className="h-8 w-40" />
                    <Skeleton className="h-4 w-64" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-24 w-24" />
                </CardContent>
                <CardFooter>
                    <Skeleton className="h-10 w-32" />
                </CardFooter>
            </Card>
        )
    }

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader>
                        <CardTitle>Company Profile</CardTitle>
                        <CardDescription>Update your company's name, address, phone, and logo.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Company Name</FormLabel>
                                    <FormControl><Input placeholder="Your Company LLC" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="address"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Address</FormLabel>
                                    <FormControl><Textarea placeholder="123 Business Rd, Suite 100" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                         <FormField
                            control={form.control}
                            name="phone"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Phone Number</FormLabel>
                                    <FormControl><Input placeholder="(123) 456-7890" {...field} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                         <div className="space-y-2">
                            <FormLabel>Company Logo</FormLabel>
                            <div className="flex items-center gap-4">
                                {logoPreview ? (
                                     <div className="relative h-20 w-20 rounded-full overflow-hidden border p-1">
                                        <Image src={logoPreview} alt="Logo preview" fill className="object-cover" />
                                     </div>
                                ) : (
                                    <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center text-xs text-muted-foreground">No Logo</div>
                                )}
                                <Input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    onChange={handleFileSelect} 
                                    className="hidden" 
                                    accept="image/png, image/jpeg, image/gif, image/svg+xml"
                                />
                                <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isSubmitting}>
                                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                                    {logoPreview ? 'Update Logo' : 'Upload Logo'}
                                </Button>
                            </div>
                         </div>
                    </CardContent>
                    <CardFooter>
                        <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save Company Settings
                        </Button>
                    </CardFooter>
                </form>
            </Form>
        </Card>
    );
}


export default function SettingsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Find the current user's profile document by their username
    const userQuery = useMemoFirebase(() => {
        if (!firestore || !user?.displayName) return null;
        return query(collection(firestore, "users"), where("username", "==", user.displayName));
    }, [firestore, user]);

    const { data: userData, isLoading: isAppUserLoading } = useCollection<AppUser>(userQuery);
    const appUser = userData?.[0];

    const form = useForm<z.infer<typeof updatePinSchema>>({
        resolver: zodResolver(updatePinSchema),
        defaultValues: {
            currentPin: "",
            newPin: "",
            confirmPin: "",
        },
    });

    async function onSubmit(values: z.infer<typeof updatePinSchema>) {
        if (!firestore || !appUser) {
            toast({ variant: "destructive", title: "Error", description: "Cannot update PIN. User data not found." });
            return;
        }

        if (values.currentPin !== appUser.pin) {
            form.setError("currentPin", { type: "manual", message: "Current PIN is incorrect." });
            return;
        }

        if (values.newPin === values.currentPin) {
            form.setError("newPin", { type: "manual", message: "New PIN cannot be the same as the old one." });
            return;
        }

        setIsSubmitting(true);
        try {
            const userDocRef = doc(firestore, 'users', appUser.id);
            await updateDoc(userDocRef, {
                pin: values.newPin
            });
            toast({ title: "PIN Updated", description: "Your PIN has been changed successfully." });
            form.reset();
        } catch (error) {
            console.error("PIN update failed:", error);
            toast({ variant: "destructive", title: "Update Failed", description: "Could not update your PIN." });
        } finally {
            setIsSubmitting(false);
        }
    }

    const isLoading = isUserLoading || isAppUserLoading;

    if (isLoading) {
        return (
            <div className="space-y-6">
                 <Skeleton className="h-64 w-full" />
                 <Skeleton className="h-64 w-full" />
                 <Skeleton className="h-64 w-full" />
            </div>
        );
    }

    return (
        <div className="grid gap-6">
            <LandingPageSettingsForm />
            <div className="grid md:grid-cols-2 gap-6">
                <CompanySettingsForm />
                <Card>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)}>
                            <CardHeader>
                                <CardTitle>Update Your PIN</CardTitle>
                                <CardDescription>Change the 4-digit PIN you use to log in.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <FormField
                                    control={form.control}
                                    name="currentPin"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Current PIN</FormLabel>
                                            <FormControl>
                                                <Input type="password" inputMode="numeric" maxLength={4} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="newPin"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>New PIN</FormLabel>
                                            <FormControl>
                                                <Input type="password" inputMode="numeric" maxLength={4} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="confirmPin"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Confirm New PIN</FormLabel>
                                            <FormControl>
                                                <Input type="password" inputMode="numeric" maxLength={4} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                    Update PIN
                                </Button>
                            </CardFooter>
                        </form>
                    </Form>
                </Card>
            </div>
        </div>
    )
}
