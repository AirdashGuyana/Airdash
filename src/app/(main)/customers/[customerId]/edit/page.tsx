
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
import { Loader2, Save, ArrowLeft, PlusCircle, X, Upload } from 'lucide-react';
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
import { Separator } from '@/components/ui/separator';

const customerFormSchema = z.object({
  firstName: z.string().min(1, { message: 'First name is required.' }),
  lastName: z.string().min(1, { message: 'Last name is required.' }),
  address: z.string().min(1, { message: 'Address is required.' }),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']),
  idNumber: z.string().min(1, { message: 'ID number is required.' }),
  tin: z.string().min(1, { message: 'TIN is required.' }),
  idImageUrlFront: z.string().optional(),
  idImageUrlBack: z.string().optional(),
});

type CustomerFormData = z.infer<typeof customerFormSchema>;

export default function EditCustomerPage() {
  const { customerId } = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user } = useUser();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingFront, setIsUploadingFront] = useState(false);
  const [isUploadingBack, setIsUploadingBack] = useState(false);
  const [imagePreviewFront, setImagePreviewFront] = useState<string | null>(null);
  const [imagePreviewBack, setImagePreviewBack] = useState<string | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  
  const fileInputFrontRef = useRef<HTMLInputElement>(null);
  const fileInputBackRef = useRef<HTMLInputElement>(null);
  
  const customerRef = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return doc(firestore, 'customers', customerId as string);
  }, [firestore, customerId]);

  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);

  const form = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      address: '',
      phoneNumber: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
    },
  });

  useEffect(() => {
    if (customer) {
      form.reset({
        firstName: customer.firstName,
        lastName: customer.lastName,
        address: customer.address,
        phoneNumber: customer.phoneNumber || '',
        idType: customer.idType,
        idNumber: customer.idNumber,
        tin: customer.tin,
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

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (side === 'front') setImagePreviewFront(result);
      else setImagePreviewBack(result);
    };
    reader.readAsDataURL(file);

    handleUpload(file, side);
  };
  
  const handleUpload = async (file: File | string, side: 'front' | 'back') => {
    if (side === 'front') setIsUploadingFront(true);
    else setIsUploadingBack(true);

    try {
        const formData = new FormData();
        if (typeof file === 'string') {
            const blob = await(await fetch(file)).blob();
            formData.append('file', blob, 'captured-id.jpg');
        } else {
            formData.append('file', file);
        }

        const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
        if (!response.ok) throw new Error('Failed to upload.');
        const { publicUrl } = await response.json();

        if (side === 'front') {
            setImagePreviewFront(publicUrl);
            form.setValue('idImageUrlFront', publicUrl);
        } else {
            setImagePreviewBack(publicUrl);
            form.setValue('idImageUrlBack', publicUrl);
        }
        toast({ title: 'Success', description: `ID image (${side}) uploaded.` });
    } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        if (side === 'front') setImagePreviewFront(customer?.idImageUrlFront || null); // Revert on failure
        else setImagePreviewBack(customer?.idImageUrlBack || null); // Revert on failure
    } finally {
        if (side === 'front') setIsUploadingFront(false);
        else setIsUploadingBack(false);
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
        details: `Added SD number ${newSdNumber.trim()} to ${customer?.firstName} ${customer?.lastName}`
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
        details: `Removed SD number ${sdToRemove} from ${customer?.firstName} ${customer?.lastName}`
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
        const updatedData: Partial<Omit<Customer, 'sdNumbers' | 'id' | 'accountNumber'>> = {
            ...values,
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
          details: `Updated details for customer: ${values.firstName} ${values.lastName}`
        });

        toast({ title: 'Customer Updated', description: `Successfully updated ${values.firstName} ${values.lastName}.` });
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

  const isUploading = isUploadingFront || isUploadingBack;
  const fullName = `${customer.firstName} ${customer.lastName}`;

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
                  <p className="text-muted-foreground">{fullName}</p>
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
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField
                          control={form.control}
                          name="firstName"
                          render={({ field }) => (
                          <FormItem>
                              <FormLabel>First Name</FormLabel>
                              <FormControl>
                              <Input placeholder="John" {...field} />
                              </FormControl>
                              <FormMessage />
                          </FormItem>
                          )}
                      />
                       <FormField
                          control={form.control}
                          name="lastName"
                          render={({ field }) => (
                          <FormItem>
                              <FormLabel>Last Name</FormLabel>
                              <FormControl>
                              <Input placeholder="Doe" {...field} />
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
                    </div>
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
                    <CardHeader><CardTitle>ID Image (Front)</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="relative aspect-[16/9] w-full max-w-sm mx-auto rounded-lg border bg-muted flex items-center justify-center">
                            {imagePreviewFront ? (
                                <Image src={imagePreviewFront} alt="ID front preview" fill className="rounded-md object-cover" />
                            ) : (
                                <span className="text-sm text-muted-foreground">No Image</span>
                            )}
                        </div>
                        <Input 
                            type="file" 
                            ref={fileInputFrontRef} 
                            onChange={(e) => handleFileSelect(e, 'front')} 
                            className="hidden" 
                            accept="image/png, image/jpeg"
                        />
                         <div className="flex justify-center gap-2">
                            <Button type="button" variant="outline" className="flex-1" onClick={() => fileInputFrontRef.current?.click()} disabled={isUploading}>
                                {isUploadingFront ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                               {imagePreviewFront ? 'Change' : 'Upload'}
                            </Button>
                            <IdCaptureDialog onImageCapture={(dataUrl) => handleUpload(dataUrl, 'front')} isUploading={isUploadingFront} />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader><CardTitle>ID Image (Back)</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                        <div className="relative aspect-[16/9] w-full max-w-sm mx-auto rounded-lg border bg-muted flex items-center justify-center">
                            {imagePreviewBack ? (
                                <Image src={imagePreviewBack} alt="ID back preview" fill className="rounded-md object-cover" />
                            ) : (
                                <span className="text-sm text-muted-foreground">No Image</span>
                            )}
                        </div>
                        <Input 
                            type="file" 
                            ref={fileInputBackRef} 
                            onChange={(e) => handleFileSelect(e, 'back')} 
                            className="hidden" 
                            accept="image/png, image/jpeg"
                        />
                         <div className="flex justify-center gap-2">
                            <Button type="button" variant="outline" className="flex-1" onClick={() => fileInputBackRef.current?.click()} disabled={isUploading}>
                                {isUploadingBack ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                               {imagePreviewBack ? 'Change' : 'Upload'}
                            </Button>
                            <IdCaptureDialog onImageCapture={(dataUrl) => handleUpload(dataUrl, 'back')} isUploading={isUploadingBack} />
                        </div>
                    </CardContent>
                </Card>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}
