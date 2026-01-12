
'use client';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useFirestore, useUser, useMemoFirebase } from "@/firebase";
import { Camera, Loader2, Save } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { collection, query, where, doc, updateDoc, setDoc } from "firebase/firestore";
import { useEffect, useState, useRef } from "react";
import type { User as AppUser, CompanyProfile } from "@/lib/types";
import { useCollection, useDoc } from "@/firebase/firestore/use-collection";
import { Skeleton } from "@/components/ui/skeleton";
import Image from "next/image";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";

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

function CompanySettingsForm() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
    const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const form = useForm<z.infer<typeof companyProfileSchema>>({
        resolver: zodResolver(companyProfileSchema),
        defaultValues: { name: "", address: "", phone: "", logoUrl: "" },
    });

    useEffect(() => {
        if (companyProfile) {
            form.reset(companyProfile);
            setCapturedImage(companyProfile.logoUrl);
        }
    }, [companyProfile, form]);
    
      useEffect(() => {
        if (isCameraOpen) {
          const getCameraPermission = async () => {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
              setHasCameraPermission(false);
              toast({ variant: 'destructive', title: 'Error', description: 'Camera not supported on this device.' });
              return;
            }
            try {
              const stream = await navigator.mediaDevices.getUserMedia({ video: true });
              setHasCameraPermission(true);
              if (videoRef.current) {
                videoRef.current.srcObject = stream;
              }
            } catch (error) {
              setHasCameraPermission(false);
              toast({ variant: 'destructive', title: 'Camera Access Denied', description: 'Please enable camera permissions.' });
            }
          };
          getCameraPermission();
        } else {
          if (videoRef.current && videoRef.current.srcObject) {
            const stream = videoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
            videoRef.current.srcObject = null;
          }
        }
      }, [isCameraOpen, toast]);

    const handleCapture = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const context = canvas.getContext('2d');
            if (context) {
                context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
                canvas.toBlob(async (blob) => {
                    if (!blob) {
                        toast({ variant: 'destructive', title: 'Error', description: 'Failed to capture image.' });
                        return;
                    }
                    setIsSubmitting(true);
                    try {
                        const formData = new FormData();
                        formData.append('file', blob, 'logo.jpg');
                        const response = await fetch('/api/upload-logo', { method: 'POST', body: formData });
                        if (!response.ok) throw new Error('Failed to upload.');
                        const { publicUrl } = await response.json();
                        setCapturedImage(publicUrl);
                        form.setValue('logoUrl', publicUrl);
                        toast({ title: 'Success', description: 'Logo uploaded.' });
                    } catch (error) {
                        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
                    } finally {
                        setIsSubmitting(false);
                        setIsCameraOpen(false);
                    }
                }, 'image/jpeg', 0.9);
            }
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
                                {capturedImage ? (
                                    <Image src={capturedImage} alt="Logo preview" width={64} height={64} className="rounded-md object-contain border p-1" />
                                ) : (
                                    <div className="w-16 h-16 rounded-md bg-muted flex items-center justify-center text-xs text-muted-foreground">No Logo</div>
                                )}
                                <Dialog open={isCameraOpen} onOpenChange={setIsCameraOpen}>
                                   <DialogTrigger asChild>
                                     <Button type="button" variant="outline">
                                       <Camera className="mr-2 h-4 w-4" />
                                       {capturedImage ? 'Update Logo' : 'Upload Logo'}
                                     </Button>
                                   </DialogTrigger>
                                   <DialogContent className="max-w-md w-full">
                                     <DialogHeader><DialogTitle>Upload Logo</DialogTitle></DialogHeader>
                                     <div className="relative w-full aspect-square overflow-hidden rounded-md bg-muted">
                                       <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
                                       <canvas ref={canvasRef} className="hidden" />
                                        {hasCameraPermission === false && (
                                           <div className="absolute inset-0 flex items-center justify-center p-4">
                                            <Alert variant="destructive">
                                                <AlertTitle>Camera Access Denied</AlertTitle>
                                                <AlertDescription>Please enable camera permissions in your browser settings.</AlertDescription>
                                            </Alert>
                                           </div>
                                       )}
                                     </div>
                                     <DialogFooter>
                                       <Button onClick={handleCapture} disabled={!hasCameraPermission || isSubmitting} className="w-full">
                                         {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                                         Capture & Upload
                                       </Button>
                                     </DialogFooter>
                                   </DialogContent>
                                 </Dialog>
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
                <Card>
                    <CardHeader>
                        <Skeleton className="h-8 w-40" />
                        <Skeleton className="h-4 w-64" />
                    </CardHeader>
                    <CardContent>
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full mt-4" />
                        <Skeleton className="h-10 w-full mt-4" />
                    </CardContent>
                    <CardFooter>
                        <Skeleton className="h-10 w-24" />
                    </CardFooter>
                </Card>
            </div>
        );
    }

    return (
        <div className="grid gap-6 md:grid-cols-2">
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
    )
}
