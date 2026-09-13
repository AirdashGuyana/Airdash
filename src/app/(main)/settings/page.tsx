

'use client';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useFirestore, useUser, useMemoFirebase, useAuth } from "@/firebase";
import { firebaseConfig } from "@/firebase/config";
import { Loader2, Save, Upload, PlusCircle, Trash2, User as UserIcon, PenTool } from "lucide-react";
import { z } from "zod";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { doc, setDoc, updateDoc, collection, addDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { useEffect, useState, useRef } from "react";
import type { CompanyProfile, LandingPageSettings, AppearanceSettings, User, AppUpdate } from "@/lib/types";
import { useDoc } from "@/firebase/firestore/use-doc";
import { useCollection } from "@/firebase/firestore/use-collection";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import Image from "next/image";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IconPicker } from "@/components/icon-picker";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { hexToHslString, hslStringToHex } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { SignatureCaptureDialog } from "@/components/customers/signature-capture-dialog";
import { IdCropSettingsCard } from "@/components/settings/id-crop-settings-card";


// Schemas for individual forms
const companyProfileSchema = z.object({
    name: z.string().min(1, "Company name is required."),
    address: z.string().min(1, "Address is required."),
    phone: z.string().min(1, "Phone number is required."),
    logoUrl: z.string().optional(),
    email: z.string().email({ message: "Please enter a valid email." }).optional().or(z.literal('')),
    website: z.string().optional().or(z.literal('')),
    tin: z.string().optional(),
    masterPin: z.string().optional(),
    enablePrintQueue: z.boolean().default(true).optional(),
    receiptPrintColor: z.boolean().default(true).optional(),
    notificationSoundUrl: z.string().url().optional().or(z.literal('')),
});
const heroSettingsSchema = z.object({ heroHeading: z.string().optional(), heroDescription: z.string().optional(), heroButtonText: z.string().optional(), heroButtonLink: z.string().optional(), heroImageUrl: z.string().optional() });
const aboutUsSettingsSchema = z.object({ aboutUsTagline: z.string().optional(), aboutUsHeading: z.string().optional(), aboutUsDescription: z.string().optional(), aboutUsImageUrl: z.string().optional() });
const featuresSettingsSchema = z.object({ features: z.array(z.object({ title: z.string().min(1, "Title is required."), description: z.string().min(1, "Description is required."), icon: z.string().optional() })).optional() });
const testimonialsSettingsSchema = z.object({ testimonials: z.array(z.object({ id: z.string(), quote: z.string().min(1, "Quote is required."), author: z.string().min(1, "Author is required."), authorTitle: z.string().optional(), avatarUrl: z.string().optional() })).optional() });
const contactSettingsSchema = z.object({ contactPersons: z.array(z.object({ id: z.string(), name: z.string().min(1, "Name is required"), number: z.string().min(1, "Number is required"), location: z.string().optional() })).optional(), contactEmail: z.string().email({ message: "Please enter a valid email." }).optional().or(z.literal('')), businessHours: z.string().optional(), facebookUrl: z.string().optional().or(z.literal('')), instagramUrl: z.string().optional().or(z.literal('')), twitterUrl: z.string().optional().or(z.literal('')), linkedinUrl: z.string().optional().or(z.literal('')) });
const footerSettingsSchema = z.object({ copyrightText: z.string().optional(), poweredByText: z.string().optional(), poweredByLogoUrl: z.string().optional(), poweredByLink: z.string().optional(), developerName: z.string().optional(), developerLink: z.string().optional().or(z.literal('')), developerLogoUrl: z.string().optional(), developerEmail: z.string().email({ message: "Please enter a valid email." }).optional().or(z.literal('')), developerPhone: z.string().optional() });

const colorSchema = z.string().regex(/^#([0-9a-f]{3}){1,2}$/i, "Invalid hex code").optional().or(z.literal(''));
const appearanceSettingsSchema = z.object({
    light: z.object({
        primary: colorSchema,
        background: colorSchema,
        accent: colorSchema,
    }).optional(),
    dark: z.object({
        primary: colorSchema,
        background: colorSchema,
        accent: colorSchema,
    }).optional(),
});


const useLandingPageSettings = () => {
    const firestore = useFirestore();
    const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, "landing_page_settings", "main") : null, [firestore]);
    const { data: settings, isLoading } = useDoc<LandingPageSettings>(settingsRef);
    return { settings, isLoading, settingsRef };
};

const handleImageUpload = async (file: File, endpoint: string) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(endpoint, { method: 'POST', body: formData });
    if (!response.ok) throw new Error('Failed to upload image.');
    const { publicUrl } = await response.json();
    return publicUrl;
};

function ColorPickerInput({ value, onChange }: { value: string, onChange: (value: string) => void }) {
    return (
        <div className="flex items-center gap-2">
            <div className="relative h-10 w-10 shrink-0">
                 <Input
                    type="color"
                    value={value || '#000000'}
                    onChange={(e) => onChange(e.target.value)}
                    className="absolute inset-0 w-full h-full p-0 border-none cursor-pointer opacity-0"
                />
                <div 
                    className="h-10 w-10 rounded-md border"
                    style={{ backgroundColor: value }}
                />
            </div>
            <Input
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="#000000"
                className="flex-1 font-mono"
            />
        </div>
    );
}

// #region Form Components

function AppearanceSettingsForm() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, "appearance_settings", "main") : null, [firestore]);
    const { data: settings, isLoading } = useDoc<AppearanceSettings>(settingsRef);

    const form = useForm<z.infer<typeof appearanceSettingsSchema>>({
        resolver: zodResolver(appearanceSettingsSchema),
        defaultValues: { 
            light: { primary: '#FBBF24', background: '#FFFFFF', accent: '#F3F4F6' },
            dark: { primary: '#FBBF24', background: '#111827', accent: '#1F2937' }
        },
    });

    useEffect(() => {
        if (settings) {
            form.reset({
                light: {
                    primary: hslStringToHex(settings.light?.primary) || '#FBBF24',
                    background: hslStringToHex(settings.light?.background) || '#FFFFFF',
                    accent: hslStringToHex(settings.light?.accent) || '#F3F4F6',
                },
                dark: {
                    primary: hslStringToHex(settings.dark?.primary) || '#FBBF24',
                    background: hslStringToHex(settings.dark?.background) || '#111827',
                    accent: hslStringToHex(settings.dark?.accent) || '#1F2937',
                }
            });
        }
    }, [settings, form]);
    
    async function onSubmit(values: z.infer<typeof appearanceSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            const dataToSave = {
                id: 'main',
                light: {
                    primary: hexToHslString(values.light?.primary),
                    background: hexToHslString(values.light?.background),
                    accent: hexToHslString(values.light?.accent),
                },
                dark: {
                    primary: hexToHslString(values.dark?.primary),
                    background: hexToHslString(values.dark?.background),
                    accent: hexToHslString(values.dark?.accent),
                }
            };

            await setDoc(settingsRef, dataToSave, { merge: true });
            toast({ title: "Appearance Settings Updated", description: "Your changes have been saved. You may need to reload the page to see them." });
        } catch (error) {
            toast({ variant: "destructive", title: "Update Failed" });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader><CardTitle>Theme Colors</CardTitle><CardDescription>Customize the application's color scheme using hex codes.</CardDescription></CardHeader>
                    <CardContent className="space-y-6">
                        <div className="grid md:grid-cols-2 gap-6">
                            <div className="space-y-4 p-4 border rounded-md">
                                <h3 className="font-medium">Light Theme</h3>
                                <FormField control={form.control} name="light.primary" render={({ field }) => (<FormItem><FormLabel>Primary</FormLabel><FormControl><ColorPickerInput value={field.value || ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="light.background" render={({ field }) => (<FormItem><FormLabel>Background</FormLabel><FormControl><ColorPickerInput value={field.value || ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="light.accent" render={({ field }) => (<FormItem><FormLabel>Accent</FormLabel><FormControl><ColorPickerInput value={field.value || ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <div className="space-y-4 p-4 border rounded-md">
                                <h3 className="font-medium">Dark Theme</h3>
                                <FormField control={form.control} name="dark.primary" render={({ field }) => (<FormItem><FormLabel>Primary</FormLabel><FormControl><ColorPickerInput value={field.value || ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="dark.background" render={({ field }) => (<FormItem><FormLabel>Background</FormLabel><FormControl><ColorPickerInput value={field.value || ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="dark.accent" render={({ field }) => (<FormItem><FormLabel>Accent</FormLabel><FormControl><ColorPickerInput value={field.value || ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                        </div>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Appearance</Button></CardFooter>
                </form>
            </Form>
        </Card>
    )
}

function HeroSettingsForm() {
    const { settings, isLoading, settingsRef } = useLandingPageSettings();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [preview, setPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const form = useForm<z.infer<typeof heroSettingsSchema>>({
        resolver: zodResolver(heroSettingsSchema),
        defaultValues: { heroHeading: '', heroDescription: '', heroButtonText: '', heroButtonLink: '', heroImageUrl: '' },
    });

    useEffect(() => {
        if (settings) {
            form.reset({ heroHeading: settings.heroHeading, heroDescription: settings.heroDescription, heroButtonText: settings.heroButtonText, heroButtonLink: settings.heroButtonLink, heroImageUrl: settings.heroImageUrl });
            setPreview(settings.heroImageUrl || null);
        }
    }, [settings, form]);

    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsSubmitting(true);
        try {
            const publicUrl = await handleImageUpload(file, '/api/upload-banner');
            form.setValue('heroImageUrl', publicUrl);
            setPreview(publicUrl);
            toast({ title: 'Success', description: 'Hero image uploaded.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setIsSubmitting(false);
        }
    };

    async function onSubmit(values: z.infer<typeof heroSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, values, { merge: true });
            toast({ title: 'Hero Section Updated' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader><CardTitle>Hero Section</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <FormField control={form.control} name="heroHeading" render={({ field }) => (<FormItem><FormLabel>Heading</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="heroDescription" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <div className="grid grid-cols-2 gap-4">
                            <FormField control={form.control} name="heroButtonText" render={({ field }) => (<FormItem><FormLabel>Button Text</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="heroButtonLink" render={({ field }) => (<FormItem><FormLabel>Button Link</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </div>
                        <div className="space-y-2">
                            <FormLabel>Banner Image</FormLabel>
                            {preview && <div className="relative aspect-video w-full max-w-md rounded-md border p-1"><Image src={preview} alt="Preview" fill className="rounded-md object-cover" unoptimized /></div>}
                            <Input type="file" ref={fileInputRef} onChange={onFileChange} className="hidden" accept="image/*" />
                            <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isSubmitting}><Upload className="mr-2" />{preview ? 'Update Image' : 'Upload Image'}</Button>
                        </div>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Section</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function AboutUsSettingsForm() {
    const { settings, isLoading, settingsRef } = useLandingPageSettings();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [preview, setPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const form = useForm<z.infer<typeof aboutUsSettingsSchema>>({
        resolver: zodResolver(aboutUsSettingsSchema),
        defaultValues: { aboutUsTagline: '', aboutUsHeading: '', aboutUsDescription: '', aboutUsImageUrl: '' },
    });

    useEffect(() => {
        if (settings) {
            form.reset({ aboutUsTagline: settings.aboutUsTagline, aboutUsHeading: settings.aboutUsHeading, aboutUsDescription: settings.aboutUsDescription, aboutUsImageUrl: settings.aboutUsImageUrl });
            setPreview(settings.aboutUsImageUrl || null);
        }
    }, [settings, form]);
    
    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsSubmitting(true);
        try {
            const publicUrl = await handleImageUpload(file, '/api/upload-id');
            form.setValue('aboutUsImageUrl', publicUrl);
            setPreview(publicUrl);
            toast({ title: 'Success', description: 'About Us image uploaded.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setIsSubmitting(false);
        }
    };

    async function onSubmit(values: z.infer<typeof aboutUsSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, values, { merge: true });
            toast({ title: 'About Us Section Updated' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) return <Skeleton className="h-96 w-full" />;
    
    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader><CardTitle>About Us Section</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <FormField control={form.control} name="aboutUsTagline" render={({ field }) => (<FormItem><FormLabel>Tagline</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="aboutUsHeading" render={({ field }) => (<FormItem><FormLabel>Heading</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="aboutUsDescription" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <div className="space-y-2">
                            <FormLabel>Image</FormLabel>
                            {preview && <div className="relative aspect-square w-full max-w-sm rounded-md border p-1"><Image src={preview} alt="Preview" fill className="rounded-md object-cover" /></div>}
                            <Input type="file" ref={fileInputRef} onChange={onFileChange} className="hidden" accept="image/*" />
                            <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isSubmitting}><Upload className="mr-2" />{preview ? 'Update Image' : 'Upload Image'}</Button>
                        </div>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Section</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function FeaturesSettingsForm() {
    const { settings, isLoading, settingsRef } = useLandingPageSettings();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    const form = useForm<z.infer<typeof featuresSettingsSchema>>({
        resolver: zodResolver(featuresSettingsSchema),
        defaultValues: { features: [] },
    });

    const { fields, append, remove } = useFieldArray({
      control: form.control,
      name: "features"
    });

    useEffect(() => {
        if (settings?.features) {
            form.reset({ features: settings.features });
        }
    }, [settings, form]);
    
    async function onSubmit(values: z.infer<typeof featuresSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, { features: values.features || [] }, { merge: true });
            toast({ title: 'Features Section Updated' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader>
                        <CardTitle>Features Section</CardTitle>
                        <CardDescription>Add, remove, and edit the features shown on your landing page.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {fields.map((item, index) => (
                            <div key={item.id} className="p-4 border rounded-md space-y-4 relative">
                                <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => remove(index)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                                <FormField
                                    control={form.control}
                                    name={`features.${index}.title`}
                                    render={({ field }) => (<FormItem><FormLabel>Title</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)}
                                />
                                <FormField
                                    control={form.control}
                                    name={`features.${index}.description`}
                                    render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)}
                                />
                                <FormField
                                    control={form.control}
                                    name={`features.${index}.icon`}
                                    render={({ field }) => (<FormItem>
                                        <FormLabel>Icon</FormLabel>
                                        <FormControl>
                                            <IconPicker
                                                value={field.value}
                                                onChange={field.onChange}
                                                defaultValue="ShieldCheck"
                                            />
                                        </FormControl>
                                        <FormDescription>
                                            Select an icon for your feature.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>)}
                                />
                            </div>
                        ))}
                         <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => append({ title: '', description: '', icon: 'ShieldCheck' })}
                        >
                            <PlusCircle className="mr-2" />
                            Add Feature
                        </Button>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Section</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function TestimonialsSettingsForm() {
    const { settings, isLoading, settingsRef } = useLandingPageSettings();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState<string | null>(null);

    const form = useForm<z.infer<typeof testimonialsSettingsSchema>>({
        resolver: zodResolver(testimonialsSettingsSchema),
        defaultValues: { testimonials: [] },
    });
    
    const { fields, append, remove } = useFieldArray({ control: form.control, name: "testimonials" });

    useEffect(() => {
        if (settings?.testimonials) {
            form.reset({ testimonials: settings.testimonials });
        }
    }, [settings, form]);
    
    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fieldId = fields[index].id;
        setUploadingAvatar(fieldId);
        try {
            const publicUrl = await handleImageUpload(file, '/api/upload-avatar');
            form.setValue(`testimonials.${index}.avatarUrl`, publicUrl);
            toast({ title: 'Success', description: 'Avatar uploaded.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setUploadingAvatar(null);
        }
    };
    
    async function onSubmit(values: z.infer<typeof testimonialsSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, values, { merge: true });
            toast({ title: 'Testimonials Section Updated' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader>
                        <CardTitle>Testimonials Section</CardTitle>
                        <CardDescription>Manage customer testimonials for the landing page.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {fields.map((item, index) => (
                            <div key={item.id} className="p-4 border rounded-md space-y-4 relative">
                                <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                                <div className="flex items-start gap-4">
                                    <div className="space-y-2">
                                        <FormLabel>Avatar</FormLabel>
                                        <Avatar className="h-24 w-24"><AvatarImage src={item.avatarUrl} /><AvatarFallback><UserIcon /></AvatarFallback></Avatar>
                                        <input type="file" id={`testimonial-avatar-${index}`} onChange={(e) => onFileChange(e, index)} className="hidden" accept="image/*" />
                                        <Button type="button" variant="outline" size="sm" onClick={() => document.getElementById(`testimonial-avatar-${index}`)?.click()} disabled={uploadingAvatar === item.id}>
                                            {uploadingAvatar === item.id ? <Loader2 className="mr-2 animate-spin" /> : <Upload className="mr-2" />}Upload
                                        </Button>
                                    </div>
                                    <div className="flex-1 space-y-4">
                                        <FormField control={form.control} name={`testimonials.${index}.quote`} render={({ field }) => (<FormItem><FormLabel>Quote</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <div className="grid grid-cols-2 gap-4">
                                            <FormField control={form.control} name={`testimonials.${index}.author`} render={({ field }) => (<FormItem><FormLabel>Author</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                            <FormField control={form.control} name={`testimonials.${index}.authorTitle`} render={({ field }) => (<FormItem><FormLabel>Author's Title</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                        <Button type="button" variant="outline" size="sm" onClick={() => append({ id: crypto.randomUUID(), quote: '', author: '', authorTitle: '', avatarUrl: '' })}><PlusCircle className="mr-2" />Add Testimonial</Button>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting || !!uploadingAvatar}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Section</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function ContactSettingsForm() {
    const { settings, isLoading, settingsRef } = useLandingPageSettings();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    const form = useForm<z.infer<typeof contactSettingsSchema>>({
        resolver: zodResolver(contactSettingsSchema),
        defaultValues: { contactPersons: [], contactEmail: '', businessHours: '', facebookUrl: '', instagramUrl: '', twitterUrl: '', linkedinUrl: '' },
    });
    
    const { fields, append, remove } = useFieldArray({ control: form.control, name: "contactPersons" });

    useEffect(() => {
        if (settings) {
            form.reset({ contactPersons: settings.contactPersons || [], contactEmail: settings.contactEmail, businessHours: settings.businessHours, facebookUrl: settings.facebookUrl, instagramUrl: settings.instagramUrl, twitterUrl: settings.twitterUrl, linkedinUrl: settings.linkedinUrl });
        }
    }, [settings, form]);
    
    async function onSubmit(values: z.infer<typeof contactSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, values, { merge: true });
            toast({ title: 'Contact Section Updated' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        } finally {
            setIsSubmitting(false);
        }
    }
    
    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader><CardTitle>Contact Section</CardTitle></CardHeader>
                    <CardContent className="space-y-6">
                        <div>
                            <h3 className="text-base font-medium mb-2">Contact Persons</h3>
                            <div className="space-y-4">
                                {fields.map((item, index) => (
                                    <div key={item.id} className="p-4 border rounded-md space-y-4 relative">
                                        <Button type="button" variant="destructive" size="icon" className="absolute top-2 right-2 h-7 w-7" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                                        <FormField control={form.control} name={`contactPersons.${index}.name`} render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name={`contactPersons.${index}.number`} render={({ field }) => (<FormItem><FormLabel>Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        <FormField control={form.control} name={`contactPersons.${index}.location`} render={({ field }) => (<FormItem><FormLabel>Location / Branch</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    </div>
                                ))}
                                <Button type="button" variant="outline" size="sm" onClick={() => append({ id: crypto.randomUUID(), name: '', number: '', location: '' })}><PlusCircle className="mr-2" />Add Contact</Button>
                            </div>
                        </div>
                        <Separator />
                        <FormField control={form.control} name="contactEmail" render={({ field }) => (<FormItem><FormLabel>General Contact Email</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="businessHours" render={({ field }) => (<FormItem><FormLabel>Business Hours</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <Separator />
                        <h3 className="text-base font-medium">Social Media</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField control={form.control} name="facebookUrl" render={({ field }) => (<FormItem><FormLabel>Facebook URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="instagramUrl" render={({ field }) => (<FormItem><FormLabel>Instagram URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="twitterUrl" render={({ field }) => (<FormItem><FormLabel>Twitter (X) URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="linkedinUrl" render={({ field }) => (<FormItem><FormLabel>LinkedIn URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </div>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Section</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function FooterSettingsForm() {
    const { settings, isLoading, settingsRef } = useLandingPageSettings();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [poweredByLogoPreview, setPoweredByLogoPreview] = useState<string | null>(null);
    const [developerLogoPreview, setDeveloperLogoPreview] = useState<string | null>(null);
    const poweredByLogoInputRef = useRef<HTMLInputElement>(null);
    const developerLogoInputRef = useRef<HTMLInputElement>(null);

    const form = useForm<z.infer<typeof footerSettingsSchema>>({
        resolver: zodResolver(footerSettingsSchema),
        defaultValues: { copyrightText: '', poweredByText: '', poweredByLogoUrl: '', poweredByLink: '', developerName: '', developerLink: '', developerLogoUrl: '', developerEmail: '', developerPhone: '' },
    });

    useEffect(() => {
        if (settings) {
            form.reset({
                copyrightText: settings.copyrightText || '',
                poweredByText: settings.poweredByText || '',
                poweredByLogoUrl: settings.poweredByLogoUrl || '',
                poweredByLink: settings.poweredByLink || '',
                developerName: settings.developerName || '',
                developerLink: settings.developerLink || '',
                developerLogoUrl: settings.developerLogoUrl || '',
                developerEmail: settings.developerEmail || '',
                developerPhone: settings.developerPhone || '',
            });
            setPoweredByLogoPreview(settings.poweredByLogoUrl || null);
            setDeveloperLogoPreview(settings.developerLogoUrl || null);
        }
    }, [settings, form]);
    
    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>, type: 'poweredBy' | 'developer') => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsSubmitting(true);
        try {
            const publicUrl = await handleImageUpload(file, '/api/upload-logo');
            if (type === 'poweredBy') {
                form.setValue('poweredByLogoUrl', publicUrl);
                setPoweredByLogoPreview(publicUrl);
            } else {
                form.setValue('developerLogoUrl', publicUrl);
                setDeveloperLogoPreview(publicUrl);
            }
            toast({ title: 'Success', description: 'Logo uploaded.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    async function onSubmit(values: z.infer<typeof footerSettingsSchema>) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, values, { merge: true });
            toast({ title: 'Footer Section Updated' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Update Failed' });
        } finally {
            setIsSubmitting(false);
        }
    }
    
    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader><CardTitle>Footer & Developer Credit</CardTitle></CardHeader>
                    <CardContent className="space-y-6">
                        <FormField control={form.control} name="copyrightText" render={({ field }) => (<FormItem><FormLabel>Copyright Text</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <Separator />
                        <h3 className="text-base font-medium">"Powered By" Section</h3>
                        <FormField control={form.control} name="poweredByText" render={({ field }) => (<FormItem><FormLabel>Text</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="poweredByLink" render={({ field }) => (<FormItem><FormLabel>Link</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <div className="space-y-2">
                            <FormLabel>Logo</FormLabel>
                            {poweredByLogoPreview && <div className="relative w-32 h-16 rounded-md border p-1 bg-muted"><Image src={poweredByLogoPreview} alt="Preview" fill className="rounded-md object-contain" /></div>}
                            <Input type="file" ref={poweredByLogoInputRef} onChange={(e) => onFileChange(e, 'poweredBy')} className="hidden" accept="image/*" />
                            <Button type="button" variant="outline" onClick={() => poweredByLogoInputRef.current?.click()} disabled={isSubmitting}><Upload className="mr-2" />{poweredByLogoPreview ? 'Update Logo' : 'Upload Logo'}</Button>
                        </div>
                        <Separator />
                        <h3 className="text-base font-medium">Developer Credit</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormField control={form.control} name="developerName" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="developerPhone" render={({ field }) => (<FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="developerEmail" render={({ field }) => (<FormItem className="md:col-span-2"><FormLabel>Email</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="developerLink" render={({ field }) => (<FormItem className="md:col-span-2"><FormLabel>Link</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </div>
                        <div className="space-y-2">
                            <FormLabel>Logo</FormLabel>
                            {developerLogoPreview && <div className="relative w-32 h-16 rounded-md border p-1 bg-muted"><Image src={developerLogoPreview} alt="Preview" fill className="rounded-md object-contain" /></div>}
                            <Input type="file" ref={developerLogoInputRef} onChange={(e) => onFileChange(e, 'developer')} className="hidden" accept="image/*" />
                            <Button type="button" variant="outline" onClick={() => developerLogoInputRef.current?.click()} disabled={isSubmitting}><Upload className="mr-2" />{developerLogoPreview ? 'Update Logo' : 'Upload Logo'}</Button>
                        </div>
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Section</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function CompanyProfileForm() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
    const { data: companyProfile, isLoading } = useDoc<CompanyProfile>(companyProfileRef);
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const [soundUrl, setSoundUrl] = useState<string | null>(null);
    
    const logoInputRef = useRef<HTMLInputElement>(null);
    const soundInputRef = useRef<HTMLInputElement>(null);

    const form = useForm<z.infer<typeof companyProfileSchema>>({
        resolver: zodResolver(companyProfileSchema),
        defaultValues: { name: "", address: "", phone: "", logoUrl: "", email: "", website: "", tin: "", masterPin: "", enablePrintQueue: true, receiptPrintColor: true, notificationSoundUrl: "" },
    });

    useEffect(() => {
        if (companyProfile) {
            form.reset(companyProfile);
            setLogoPreview(companyProfile.logoUrl || null);
            setSoundUrl(companyProfile.notificationSoundUrl || null);
        }
    }, [companyProfile, form]);
    
    const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>, fileType: 'logo' | 'sound') => {
        const file = e.target.files?.[0];
        if (!file) return;

        const endpoint = fileType === 'logo' ? '/api/upload-logo' : '/api/upload-sound';
        const formKey = fileType === 'logo' ? 'logoUrl' : 'notificationSoundUrl';
        const stateSetter = fileType === 'logo' ? setLogoPreview : setSoundUrl;
        
        setIsSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const response = await fetch(endpoint, { method: 'POST', body: formData });
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || `Failed to upload ${fileType}.`);
            }
            const { publicUrl } = await response.json();
            
            form.setValue(formKey, publicUrl);
            stateSetter(publicUrl);
            toast({ title: 'Success', description: `${fileType === 'logo' ? 'Logo' : 'Sound'} uploaded.` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setIsSubmitting(false);
            if (e.target) e.target.value = '';
        }
    };

    async function onSubmit(values: z.infer<typeof companyProfileSchema>) {
        if (!companyProfileRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(companyProfileRef, { id: 'main', ...values }, { merge: true });
            toast({ title: "Company Profile Updated" });
        } catch (error) {
            toast({ variant: "destructive", title: "Update Failed" });
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading) return <Skeleton className="h-96 w-full" />;

    return (
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader><CardTitle>Company Profile</CardTitle><CardDescription>Update your company's name, address, and contact information.</CardDescription></CardHeader>
                    <CardContent className="space-y-4">
                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Company Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="address" render={({ field }) => (<FormItem><FormLabel>Address</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="phone" render={({ field }) => (<FormItem><FormLabel>Phone Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="email" render={({ field }) => (<FormItem><FormLabel>Company Email</FormLabel><FormControl><Input placeholder="contact@company.com" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="website" render={({ field }) => (<FormItem><FormLabel>Company Website</FormLabel><FormControl><Input placeholder="https://company.com" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <FormField control={form.control} name="tin" render={({ field }) => (<FormItem><FormLabel>License No.</FormLabel><FormControl><Input placeholder="123456789" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        <div className="space-y-2">
                            <FormLabel>Company Logo</FormLabel>
                            <div className="flex items-center gap-4">
                                {logoPreview ? <div className="relative h-20 w-20 rounded-full overflow-hidden border p-1"><Image src={logoPreview} alt="Logo preview" fill className="object-cover" /></div> : <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center text-xs text-muted-foreground">No Logo</div>}
                                <Input type="file" ref={logoInputRef} onChange={(e) => onFileChange(e, 'logo')} className="hidden" accept="image/*" />
                                <Button type="button" variant="outline" onClick={() => logoInputRef.current?.click()} disabled={isSubmitting}><Upload className="mr-2" />{logoPreview ? 'Update Logo' : 'Upload Logo'}</Button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <FormLabel>Notification Sound</FormLabel>
                            {soundUrl && <audio controls src={soundUrl} className="w-full max-w-sm" />}
                            <Input type="file" ref={soundInputRef} onChange={(e) => onFileChange(e, 'sound')} className="hidden" accept="audio/*" />
                            <Button type="button" variant="outline" onClick={() => soundInputRef.current?.click()} disabled={isSubmitting}><Upload className="mr-2" />{soundUrl ? 'Update Sound' : 'Upload Sound'}</Button>
                            <FormDescription>Upload a sound file (.mp3, .wav) for new chat notifications.</FormDescription>
                        </div>
                        <Separator />
                        <FormField
                            control={form.control}
                            name="masterPin"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Master Management PIN</FormLabel>
                                    <FormControl>
                                        <Input type="password" placeholder="Set a PIN to lock the Master Management page" {...field} value={field.value || ''} />
                                    </FormControl>
                                    <FormDescription>
                                        Leave blank to disable the PIN lock.
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <Separator />
                        <FormField
                            control={form.control}
                            name="enablePrintQueue"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">
                                            Transaction Print Queue
                                        </FormLabel>
                                        <FormDescription>
                                            Enable to send transactions to a queue for batch printing. Disable for remote offices.
                                        </FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                         <Separator />
                        <FormField
                            control={form.control}
                            name="receiptPrintColor"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">
                                            Color Receipts
                                        </FormLabel>
                                        <FormDescription>
                                            Enable for full color receipts. Disable for black and white printing.
                                        </FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />
                    </CardContent>
                    <CardFooter><Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Company Profile</Button></CardFooter>
                </form>
            </Form>
        </Card>
    );
}

function FirebaseSettingsForm() {
    const { toast } = useToast();
    const [configJson, setConfigJson] = useState('');
    const [fields, setFields] = useState({
        apiKey: '',
        projectId: '',
        appId: '',
        authDomain: '',
        messagingSenderId: '',
    });
    
    // Load current configuration on mount
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const stored = window.localStorage.getItem('custom_firebase_config');
            if (stored) {
                try {
                    const parsed = JSON.parse(stored);
                    setFields(parsed);
                    setConfigJson(JSON.stringify(parsed, null, 2));
                } catch (e) {}
            } else {
                // Show default config as placeholder
                setFields(firebaseConfig);
                setConfigJson(JSON.stringify(firebaseConfig, null, 2));
            }
        }
    }, []);

    const handleJsonChange = (val: string) => {
        setConfigJson(val);
        try {
            // Attempt to parse and auto-fill fields if valid
            const cleanVal = val.trim().replace(/^const\s+firebaseConfig\s*=\s*/, '').replace(/;$/, '');
            const parsed = JSON.parse(cleanVal);
            if (parsed.projectId && parsed.apiKey) {
                setFields({
                    apiKey: parsed.apiKey || '',
                    projectId: parsed.projectId || '',
                    appId: parsed.appId || '',
                    authDomain: parsed.authDomain || '',
                    messagingSenderId: parsed.messagingSenderId || '',
                });
            }
        } catch (e) {
            // Silently fail parsing while typing
        }
    };

    const handleFieldChange = (key: string, value: string) => {
        const updated = { ...fields, [key]: value };
        setFields(updated);
        setConfigJson(JSON.stringify(updated, null, 2));
    };

    const handleApply = () => {
        if (!fields.projectId || !fields.apiKey || !fields.appId) {
            toast({
                variant: 'destructive',
                title: 'Invalid Config',
                description: 'Project ID, API Key, and App ID are required.',
            });
            return;
        }

        if (typeof window !== 'undefined') {
            window.localStorage.setItem('custom_firebase_config', JSON.stringify(fields));
            toast({
                title: 'Firebase Project Updated',
                description: 'Reloading app to apply project changes...',
            });
            setTimeout(() => {
                window.location.reload();
            }, 1500);
        }
    };

    const handleReset = () => {
        if (typeof window !== 'undefined') {
            window.localStorage.removeItem('custom_firebase_config');
            toast({
                title: 'Reset to Default Project',
                description: 'Reloading app to apply default configuration...',
            });
            setTimeout(() => {
                window.location.reload();
            }, 1500);
        }
    };

    const isUsingCustom = typeof window !== 'undefined' && !!window.localStorage.getItem('custom_firebase_config');

    return (
        <Card className="border-border/40">
            <CardHeader>
                <CardTitle>Firebase Project Settings</CardTitle>
                <CardDescription>
                    Connect this instance to a different Firebase project. Changes are saved locally to your browser.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {isUsingCustom ? (
                    <div className="bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 p-4 rounded-xl text-xs flex flex-col gap-1">
                        <span className="font-bold">⚠️ Custom Firebase Project Active</span>
                        <span>You are currently connected to project: <span className="font-mono font-bold">{fields.projectId}</span>.</span>
                    </div>
                ) : (
                    <div className="bg-zinc-500/10 border border-zinc-500/20 text-zinc-800 dark:text-zinc-300 p-4 rounded-xl text-xs flex flex-col gap-1">
                        <span className="font-bold">ℹ️ Default Firebase Project Active</span>
                        <span>Connected to default project: <span className="font-mono font-bold">{fields.projectId}</span>.</span>
                    </div>
                )}

                <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Paste Firebase Config JSON</label>
                    <Textarea 
                        placeholder={`{\n  "projectId": "...",\n  "apiKey": "...",\n  ...\n}`}
                        value={configJson}
                        onChange={(e) => handleJsonChange(e.target.value)}
                        rows={6}
                        className="font-mono text-xs"
                    />
                    <p className="text-[11px] text-muted-foreground">
                        Paste the <code>firebaseConfig</code> object from your Firebase console. The fields below will auto-fill.
                    </p>
                </div>

                <div className="border-t border-border/10 pt-4 space-y-4">
                    <h3 className="text-sm font-semibold">Individual Config Fields</h3>
                    <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-muted-foreground">Project ID</label>
                            <Input value={fields.projectId} onChange={(e) => handleFieldChange('projectId', e.target.value)} placeholder="e.g. project-id-123" />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-muted-foreground">API Key</label>
                            <Input value={fields.apiKey} onChange={(e) => handleFieldChange('apiKey', e.target.value)} placeholder="AIzaSy..." />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-muted-foreground">App ID</label>
                            <Input value={fields.appId} onChange={(e) => handleFieldChange('appId', e.target.value)} placeholder="1:1234:web:..." />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-muted-foreground">Auth Domain</label>
                            <Input value={fields.authDomain} onChange={(e) => handleFieldChange('authDomain', e.target.value)} placeholder="project.firebaseapp.com" />
                        </div>
                        <div className="space-y-1.5 md:col-span-2">
                            <label className="text-xs font-bold text-muted-foreground">Messaging Sender ID</label>
                            <Input value={fields.messagingSenderId} onChange={(e) => handleFieldChange('messagingSenderId', e.target.value)} placeholder="e.g. 1234567890" />
                        </div>
                    </div>
                </div>
            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row gap-3 border-t border-border/10 pt-4">
                <Button onClick={handleApply} className="w-full sm:w-auto font-bold rounded-xl bg-primary text-primary-foreground">
                    Apply & Switch Project
                </Button>
                {isUsingCustom && (
                    <Button onClick={handleReset} variant="outline" className="w-full sm:w-auto font-bold rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive">
                        Reset to Default Project
                    </Button>
                )}
            </CardFooter>
        </Card>
    );
}

function MyProfileForm() {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    
    const userDocRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
    const { data: userProfile, isLoading } = useDoc<User>(userDocRef);
    
    const [signaturePreview, setSignaturePreview] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (userProfile?.signatureDataUrl) {
            setSignaturePreview(userProfile.signatureDataUrl);
        }
    }, [userProfile]);

    const handleSaveSignature = async (signatureDataUrl: string) => {
        if (!userDocRef) return;
        setIsSaving(true);
        try {
            await setDoc(userDocRef, { signatureDataUrl }, { merge: true });
            setSignaturePreview(signatureDataUrl);
            toast({ title: 'Signature Updated', description: 'Your personal signature has been saved.' });
        } catch (e) {
            console.error(e);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to save signature.' });
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return (
            <Card>
                <CardHeader>
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-4 w-64" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-28 w-full" />
                    <Skeleton className="h-10 w-full" />
                </CardContent>
            </Card>
        );
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>My Profile</CardTitle>
                <CardDescription>
                    Manage your personal account profile, including your digital signature for printed receipts.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="grid md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground uppercase">Username</label>
                        <Input value={userProfile?.username || ''} disabled />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground uppercase">Email Address</label>
                        <Input value={userProfile?.email || ''} disabled />
                    </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-border/10">
                    <div className="space-y-1">
                        <h4 className="text-sm font-semibold">Personal Digital Signature</h4>
                        <p className="text-xs text-muted-foreground">
                            This signature will be pre-filled under the &quot;Managing Director&quot; line on printed receipts when pre-signing is selected.
                        </p>
                    </div>

                    <div className="relative h-28 w-full max-w-md rounded-lg border bg-white flex items-center justify-center overflow-hidden">
                        {signaturePreview ? (
                            <img src={signaturePreview} alt="Signature preview" className="h-full object-contain p-2" />
                        ) : (
                            <span className="text-sm text-muted-foreground">No Signature captured yet.</span>
                        )}
                    </div>

                    <div className="max-w-md">
                        <SignatureCaptureDialog onSave={handleSaveSignature}>
                            <Button type="button" variant="outline" className="w-full" disabled={isSaving}>
                                <PenTool className="mr-2 h-4 w-4" />
                                {signaturePreview ? 'Update Signature' : 'Capture Signature'}
                            </Button>
                        </SignatureCaptureDialog>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

// #endregion


// ─── Manage App Updates ──────────────────────────────────────────────────────
function ManageUpdatesForm() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [type, setType] = useState<AppUpdate['type']>('feature');
    const [isSaving, setIsSaving] = useState(false);

    const updatesQuery = useMemoFirebase(
        () => firestore ? collection(firestore, 'app_updates') : null,
        [firestore]
    );
    const { data: updates, isLoading } = useCollection<AppUpdate>(updatesQuery);

    const handleAdd = async () => {
        if (!firestore || !title.trim() || !body.trim()) return;
        setIsSaving(true);
        try {
            await addDoc(collection(firestore, 'app_updates'), {
                title: title.trim(),
                body: body.trim(),
                type,
                active: true,
                publishedAt: serverTimestamp(),
            });
            setTitle(''); setBody(''); setType('feature');
            toast({ title: 'Banner Published', description: 'The update banner is now live on the dashboard.' });
        } catch {
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to publish banner.' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggle = async (update: AppUpdate) => {
        if (!firestore) return;
        await updateDoc(doc(firestore, 'app_updates', update.id), { active: !update.active });
    };

    const handleDelete = async (id: string) => {
        if (!firestore) return;
        await deleteDoc(doc(firestore, 'app_updates', id));
    };

    const TYPE_COLORS: Record<AppUpdate['type'], string> = {
        feature: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
        fix: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
        info: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
        alert: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Dashboard Update Banners</CardTitle>
                <CardDescription>Publish announcements that appear at the top of the dashboard for all users. Users can dismiss individual banners.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {/* Create new banner */}
                <div className="space-y-3 p-4 border rounded-xl bg-muted/30">
                    <h3 className="font-semibold text-sm">Publish New Banner</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                            <Input placeholder="Banner title (e.g. New bulk export feature)" value={title} onChange={e => setTitle(e.target.value)} />
                        </div>
                        <Select value={type} onValueChange={(v: AppUpdate['type']) => setType(v)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="feature">✨ Feature</SelectItem>
                                <SelectItem value="fix">🐛 Bug Fix</SelectItem>
                                <SelectItem value="info">ℹ️ Info</SelectItem>
                                <SelectItem value="alert">📢 Notice</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Textarea placeholder="Describe what changed or what users should know…" value={body} onChange={e => setBody(e.target.value)} rows={2} />
                    <Button onClick={handleAdd} disabled={isSaving || !title.trim() || !body.trim()} className="w-full sm:w-auto">
                        {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                        Publish Banner
                    </Button>
                </div>

                {/* Existing banners */}
                {isLoading ? (
                    <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /><span className="text-sm">Loading banners…</span></div>
                ) : !updates || updates.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">No banners yet.</p>
                ) : (
                    <div className="space-y-2">
                        {updates.sort((a, b) => (b.publishedAt?.seconds ?? 0) - (a.publishedAt?.seconds ?? 0)).map(u => (
                            <div key={u.id} className="flex items-start gap-3 p-3 border rounded-xl">
                                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md flex-shrink-0 mt-0.5 ${TYPE_COLORS[u.type]}`}>
                                    {u.type}
                                </span>
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium text-sm truncate">{u.title}</p>
                                    <p className="text-xs text-muted-foreground truncate">{u.body}</p>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                    <button
                                        onClick={() => handleToggle(u)}
                                        className={`text-xs font-semibold px-2 py-1 rounded-lg transition-colors ${
                                            u.active ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-muted text-muted-foreground hover:bg-muted/60'
                                        }`}
                                    >
                                        {u.active ? 'Live' : 'Hidden'}
                                    </button>
                                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDelete(u.id)}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export default function SettingsPage() {
    const { isUserLoading } = useUser();

    if (isUserLoading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-96 w-full" />
                <Skeleton className="h-64 w-full" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <Tabs defaultValue="general" className="w-full">
                <TabsList className="grid w-full grid-cols-7">
                    <TabsTrigger value="general">General</TabsTrigger>
                    <TabsTrigger value="avatar-crop">ID Avatar Crop</TabsTrigger>
                    <TabsTrigger value="profile">My Profile</TabsTrigger>
                    <TabsTrigger value="appearance">Appearance</TabsTrigger>
                    <TabsTrigger value="landing-page">Landing Page</TabsTrigger>
                    <TabsTrigger value="firebase">Firebase</TabsTrigger>
                    <TabsTrigger value="updates">Updates</TabsTrigger>
                </TabsList>
                <TabsContent value="general" className="mt-6 space-y-6">
                    <CompanyProfileForm />
                </TabsContent>
                <TabsContent value="avatar-crop" className="mt-6 space-y-6">
                    <IdCropSettingsCard />
                </TabsContent>
                <TabsContent value="profile" className="mt-6 space-y-6">
                    <MyProfileForm />
                </TabsContent>
                 <TabsContent value="appearance" className="mt-6 space-y-6">
                    <AppearanceSettingsForm />
                </TabsContent>
                <TabsContent value="landing-page" className="mt-6 space-y-6">
                    <HeroSettingsForm />
                    <AboutUsSettingsForm />
                    <FeaturesSettingsForm />
                    <TestimonialsSettingsForm />
                    <ContactSettingsForm />
                    <FooterSettingsForm />
                </TabsContent>
                <TabsContent value="firebase" className="mt-6 space-y-6">
                    <FirebaseSettingsForm />
                </TabsContent>
                <TabsContent value="updates" className="mt-6 space-y-6">
                    <ManageUpdatesForm />
                </TabsContent>
            </Tabs>
        </div>
    )
}
