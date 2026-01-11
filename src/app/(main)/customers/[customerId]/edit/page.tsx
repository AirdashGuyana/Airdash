
'use client';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRef, useState, useEffect } from 'react';
import { Camera, Loader2, Save, ArrowLeft, PlusCircle, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc, serverTimestamp, arrayUnion, arrayRemove } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { logActivity } from '@/lib/activity-log';

const customerFormSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  address: z.string().min(1, { message: 'Address is required.' }),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']),
  idNumber: z.string().min(1, { message: 'ID number is required.' }),
  tin: z.string().min(1, { message: 'TIN is required.' }),
  idImageUrl: z.string().optional(),
});

type CustomerFormData = z.infer<typeof customerFormSchema>;

export default function EditCustomerPage() {
  const { customerId } = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user } = useUser();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const customerRef = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return doc(firestore, 'customers', customerId as string);
  }, [firestore, customerId]);

  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);

  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      name: '',
      address: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      idImageUrl: '',
    },
  });

  useEffect(() => {
    if (customer) {
      form.reset({
        name: customer.name,
        address: customer.address,
        idType: customer.idType,
        idNumber: customer.idNumber,
        tin: customer.tin,
        idImageUrl: customer.idImageUrl,
      });
      if (customer.idImageUrl) {
        setCapturedImage(customer.idImageUrl);
      }
    }
  }, [customer, form]);

  useEffect(() => {
    if (isCameraOpen) {
      const getCameraPermission = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setHasCameraPermission(false);
          toast({ variant: 'destructive', title: 'Error', description: 'Camera not supported on this device.' });
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
          setHasCameraPermission(true);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        } catch (error) {
          console.error('Error accessing camera:', error);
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
                        formData.append('file', blob, 'id-image.jpg');
                        const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
                        if (!response.ok) throw new Error('Failed to upload.');
                        const { publicUrl } = await response.json();
                        setCapturedImage(publicUrl);
                        form.setValue('idImageUrl', publicUrl);
                        toast({ title: 'Success', description: 'ID image uploaded.' });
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
  
  const handleAddSdNumber = async () => {
    if (!newSdNumber.trim() || !customerRef) return;
    setIsSubmitting(true);
    try {
      await updateDoc(customerRef, {
        sdNumbers: arrayUnion(newSdNumber.trim())
      });

      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Customer',
        entityId: customerId as string,
        details: `Added SD number ${newSdNumber.trim()} to ${customer?.name}`
      });
      
      toast({ title: 'SD Number Added', description: `Successfully added ${newSdNumber}.` });
      setNewSdNumber('');
    } catch (error) {
      console.error("Failed to add SD number:", error);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not add SD number.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveSdNumber = async (sdToRemove: string) => {
    if (!customerRef) return;
    setIsSubmitting(true);
    try {
      await updateDoc(customerRef, {
        sdNumbers: arrayRemove(sdToRemove)
      });
      
      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Customer',
        entityId: customerId as string,
        details: `Removed SD number ${sdToRemove} from ${customer?.name}`
      });

      toast({ title: 'SD Number Removed', description: `Successfully removed ${sdToRemove}.` });
    } catch (error) {
      console.error("Failed to remove SD number:", error);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not remove SD number.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const capitalizeWords = (str: string) => {
    if (!str) return '';
    return str.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
  };

  async function onSubmit(values: CustomerFormData) {
    if (!firestore || !customerRef) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is not available.' });
      return;
    }
    setIsSubmitting(true);
    try {
        const formattedName = capitalizeWords(values.name);
        const updatedData: Partial<Omit<Customer, 'sdNumbers' | 'id'>> = {
            ...values,
            name: formattedName,
            updatedAt: serverTimestamp(),
        };
        
        updatedData.idImageUrl = values.idImageUrl || '';

        await updateDoc(customerRef, updatedData);

        logActivity({
          firestore,
          user,
          action: 'update',
          entityType: 'Customer',
          entityId: customerId as string,
          details: `Updated details for customer: ${formattedName}`
        });

        toast({ title: 'Customer Updated', description: `Successfully updated ${formattedName}.` });
        router.push(`/customers/${customerId}`);
    } catch (error) {
        console.error("Failed to update customer:", error);
        toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not update customer details.' });
    } finally {
        setIsSubmitting(false);
    }
  }

  if (isCustomerLoading) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10" />
            <Skeleton className="h-8 w-48" />
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-20 w-full" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <Skeleton className="h-10 w-32" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="p-4 md:p-6">
        <Card>
            <CardHeader><CardTitle>Customer Not Found</CardTitle></CardHeader>
            <CardContent><p>The customer you are looking for does not exist.</p></CardContent>
        </Card>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Button onClick={() => router.back()} variant="outline" size="icon" className="h-9 w-9 shrink-0">
                  <ArrowLeft className="h-5 w-5" />
                  <span className="sr-only">Back</span>
              </Button>
              <div>
                  <h1 className="text-2xl font-semibold md:text-3xl">Edit Customer</h1>
                  <p className="text-muted-foreground">{customer.name}</p>
              </div>
            </div>
            <div className="flex w-full md:w-auto justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Save Changes
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
                <Card>
                    <CardHeader><CardTitle>Personal Details</CardTitle></CardHeader>
                    <CardContent className="space-y-6">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Name</FormLabel>
                            <FormControl>
                            <Input placeholder="John Doe" {...field} />
                            </FormControl>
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
                            <FormControl>
                            <Textarea placeholder="123 Main St, Anytown, USA" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader><CardTitle>Identification</CardTitle></CardHeader>
                    <CardContent className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                            control={form.control}
                            name="idType"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>ID Type</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl><SelectTrigger><SelectValue placeholder="Select ID type" /></SelectTrigger></FormControl>
                                    <SelectContent>
                                    <SelectItem value="ID">ID</SelectItem>
                                    <SelectItem value="PASSPORT">Passport</SelectItem>
                                    <SelectItem value="DRIVERS">Driver's License</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                            <FormField
                            control={form.control}
                            name="idNumber"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>ID Number</FormLabel>
                                <FormControl><Input placeholder="Enter ID number" {...field} /></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                        </div>
                        <FormField
                            control={form.control}
                            name="tin"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>TIN</FormLabel>
                                <FormControl><Input placeholder="Taxpayer ID Number" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader><CardTitle>SD Numbers</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                        {customer.sdNumbers?.map(sd => (
                            <Badge key={sd} variant="secondary" className="flex items-center gap-1 text-sm py-1">
                            {sd}
                            <Button 
                                type="button"
                                size="icon" 
                                variant="ghost" 
                                className="h-4 w-4 rounded-full"
                                onClick={() => handleRemoveSdNumber(sd)}
                                disabled={isSubmitting}
                            >
                                <X className="h-3 w-3" />
                                <span className="sr-only">Remove {sd}</span>
                            </Button>
                            </Badge>
                        ))}
                        {(!customer.sdNumbers || customer.sdNumbers.length === 0) && (
                            <p className="text-sm text-muted-foreground">No SD numbers assigned.</p>
                        )}
                        </div>
                        <div className="flex gap-2 pt-2">
                            <Input 
                            placeholder="Add new SD Number" 
                            value={newSdNumber}
                            onChange={(e) => setNewSdNumber(e.target.value)}
                            className="max-w-xs"
                            />
                            <Button type="button" size="icon" onClick={handleAddSdNumber} disabled={isSubmitting || !newSdNumber.trim()}>
                            <PlusCircle className="h-4 w-4" />
                            <span className="sr-only">Add SD Number</span>
                            </Button>
                        </div>
                    </CardContent>
                 </Card>
            </div>
            <div className="lg:col-span-1 space-y-6">
                <Card>
                    <CardHeader><CardTitle>ID Image</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="relative aspect-[3/4] w-full max-w-xs mx-auto rounded-lg border bg-muted flex items-center justify-center">
                            {capturedImage ? (
                                <Image src={capturedImage} alt="ID preview" fill className="rounded-md object-cover" />
                            ) : (
                                <span className="text-sm text-muted-foreground">No Image</span>
                            )}
                        </div>
                        <Dialog open={isCameraOpen} onOpenChange={setIsCameraOpen}>
                           <DialogTrigger asChild>
                             <Button type="button" variant="outline" className="w-full">
                               <Camera className="mr-2 h-4 w-4" />
                               {capturedImage ? 'Retake ID Image' : 'Attach ID Image'}
                             </Button>
                           </DialogTrigger>
                           <DialogContent className="max-w-md w-full">
                             <DialogHeader><DialogTitle>Capture ID Image</DialogTitle></DialogHeader>
                             <div className="relative w-full aspect-[3/4] overflow-hidden rounded-md bg-muted">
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
                    </CardContent>
                </Card>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}
