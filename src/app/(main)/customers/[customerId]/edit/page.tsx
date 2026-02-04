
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
import { Loader2, Save, ArrowLeft, PlusCircle, X, Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc, serverTimestamp, arrayUnion, arrayRemove } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { logActivity } from '@/lib/activity-log';
import { IdCaptureDialog } from '@/components/customers/id-capture-dialog';

const customerFormSchema = z.object({
  name: z.string().min(1, { message: 'Name is required.' }),
  address: z.string().min(1, { message: 'Address is required.' }),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']),
  idNumber: z.string().min(1, { message: 'ID number is required.' }),
  tin: z.string().min(1, { message: 'TIN is required.' }),
  sourceOfGold: z.string().optional(),
  idImageUrlFront: z.string().optional(),
  idImageUrlBack: z.string().optional(),
});

type CustomerFormData = z.infer<typeof customerFormSchema>;

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};


export default function EditCustomerPage() {
  const { customerId } = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user } = useUser();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [imagePreviewFront, setImagePreviewFront] = useState<string | null>(null);
  const [imagePreviewBack, setImagePreviewBack] = useState<string | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  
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
      phoneNumber: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sourceOfGold: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
    },
  });

  useEffect(() => {
    if (customer) {
      form.reset({
        name: customer.name,
        address: customer.address,
        phoneNumber: customer.phoneNumber || '',
        idType: customer.idType,
        idNumber: customer.idNumber,
        tin: customer.tin,
        sourceOfGold: customer.sourceOfGold || '',
        idImageUrlFront: customer.idImageUrlFront,
        idImageUrlBack: customer.idImageUrlBack,
      });
      if (customer.idImageUrlFront) {
        setImagePreviewFront(customer.idImageUrlFront);
      }
      if (customer.idImageUrlBack) {
        setImagePreviewBack(customer.idImageUrlBack);
      }
    }
  }, [customer, form]);
  
  const handleCaptureComplete = async (images: { front: string, back: string }) => {
    setIsUploading(true);
    
    const uploadImage = async (dataUrl: string, side: 'front' | 'back') => {
        const blob = await(await fetch(dataUrl)).blob();
        const formData = new FormData();
        formData.append('file', blob, 'captured-id.jpg');

        const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
        if (!response.ok) {
            throw new Error(`Failed to upload ${side} image.`);
        }
        const { publicUrl } = await response.json();
        return { publicUrl, side };
    };
    
    try {
        const [frontResult, backResult] = await Promise.all([
            uploadImage(images.front, 'front'),
            uploadImage(images.back, 'back')
        ]);
        
        setImagePreviewFront(frontResult.publicUrl);
        form.setValue('idImageUrlFront', frontResult.publicUrl);
        
        setImagePreviewBack(backResult.publicUrl);
        form.setValue('idImageUrlBack', backResult.publicUrl);
        
        toast({ title: 'Upload Complete', description: 'Both ID images have been uploaded.' });
    } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
    } finally {
        setIsUploading(false);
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

  async function onSubmit(values: CustomerFormData) {
    if (!firestore || !customerRef) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is not available.' });
      return;
    }
    setIsSubmitting(true);
    try {
        const formattedName = toTitleCase(values.name);
        const updatedData: Partial<Omit<Customer, 'sdNumbers' | 'id' | 'accountNumber' | 'documents'>> = {
            ...values,
            name: formattedName,
            updatedAt: serverTimestamp(),
        };
        
        updatedData.idImageUrlFront = values.idImageUrlFront || '';
        updatedData.idImageUrlBack = values.idImageUrlBack || '';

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
                  <p className="text-muted-foreground">{toTitleCase(customer.name)}</p>
              </div>
            </div>
            <div className="flex w-full md:w-auto justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting || isUploading}>
                  {(isSubmitting || isUploading) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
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
                            <FormLabel>Full Name</FormLabel>
                            <FormControl>
                            <Input placeholder="John Doe" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                     <FormField
                        control={form.control}
                        name="phoneNumber"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Contact Number</FormLabel>
                            <FormControl>
                            <Input placeholder="e.g. 592-123-4567" {...field} />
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
                        <FormField
                            control={form.control}
                            name="sourceOfGold"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Source of Gold</FormLabel>
                                <FormControl><Input placeholder="e.g. Mining, Inheritance" {...field} value={field.value || ''} /></FormControl>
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
                    <CardHeader><CardTitle>ID Images</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                         <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <FormLabel>Front</FormLabel>
                                <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                                    {imagePreviewFront ? (
                                        <Image src={imagePreviewFront} alt="ID front preview" fill className="rounded-md object-cover" />
                                    ) : (
                                        <span className="text-sm text-muted-foreground">No Image</span>
                                    )}
                                </div>
                            </div>
                            <div className="space-y-2">
                                <FormLabel>Back</FormLabel>
                                <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                                    {imagePreviewBack ? (
                                        <Image src={imagePreviewBack} alt="ID back preview" fill className="rounded-md object-cover" />
                                    ) : (
                                        <span className="text-sm text-muted-foreground">No Image</span>
                                    )}
                                </div>
                            </div>
                        </div>
                        <IdCaptureDialog 
                            onCaptureComplete={handleCaptureComplete}
                            isUploading={isUploading}
                        >
                            <Button type="button" variant="outline" className="w-full" disabled={isUploading}>
                                {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                                Capture ID Card (Front & Back)
                            </Button>
                        </IdCaptureDialog>
                    </CardContent>
                </Card>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}
