
'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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
import { useRef, useState } from 'react';
import { Loader2, Plus, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import Image from 'next/image';
import { logActivity } from '@/lib/activity-log';
import { IdCaptureDialog } from './id-capture-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

const customerFormSchema = z.object({
  firstName: z.string().min(1, { message: 'First name is required.' }),
  lastName: z.string().min(1, { message: 'Last name is required.' }),
  address: z.string().min(5, { message: 'Address is required.' }),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']),
  idNumber: z.string().min(1, { message: 'ID number is required.' }),
  tin: z.string().min(1, { message: 'TIN is required.' }),
  sdNumber: z.string().min(1, { message: 'SD# is required.' }),
  idImageUrlFront: z.string().optional(),
  idImageUrlBack: z.string().optional(),
});

function AddCustomerForm({ onFinished }: { onFinished: () => void }) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const { user } = useUser();
  const [isUploadingFront, setIsUploadingFront] = useState(false);
  const [isUploadingBack, setIsUploadingBack] = useState(false);

  const [imagePreviewFront, setImagePreviewFront] = useState<string | null>(null);
  const [imagePreviewBack, setImagePreviewBack] = useState<string | null>(null);
  const fileInputFrontRef = useRef<HTMLInputElement>(null);
  const fileInputBackRef = useRef<HTMLInputElement>(null);

  const form = useForm<z.infer<typeof customerFormSchema>>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      address: '',
      phoneNumber: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sdNumber: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
    },
  });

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
            const blob = await (await fetch(file)).blob();
            formData.append('file', blob, 'captured-id.jpg');
        } else {
            formData.append('file', file);
        }

        const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
        if (!response.ok) throw new Error('Failed to upload.');
        const { publicUrl } = await response.json();
        
        if (side === 'front') {
            form.setValue('idImageUrlFront', publicUrl);
            setImagePreviewFront(publicUrl);
        } else {
            form.setValue('idImageUrlBack', publicUrl);
            setImagePreviewBack(publicUrl);
        }
        toast({ title: 'Success', description: `ID image (${side}) uploaded.` });
    } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        if (side === 'front') setImagePreviewFront(null);
        else setImagePreviewBack(null);
    } finally {
        if (side === 'front') setIsUploadingFront(false);
        else setIsUploadingBack(false);
    }
  };
  
  const generateAccountNumber = (firstName: string, lastName: string) => {
    const firstInitial = firstName.charAt(0).toUpperCase();
    const lastInitial = lastName.charAt(0).toUpperCase();
    const uniqueId = Math.random().toString().slice(2, 8); // 6-digit random number
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };

  async function onSubmit(values: z.infer<typeof customerFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    const accountNumber = generateAccountNumber(values.firstName, values.lastName);

    const customerData = {
      ...values,
      firstName: values.firstName,
      lastName: values.lastName,
      accountNumber,
      sdNumbers: values.sdNumber ? [values.sdNumber] : [],
      createdAt: serverTimestamp(),
      idImageUrlFront: values.idImageUrlFront || '',
      idImageUrlBack: values.idImageUrlBack || '',
    };
    delete (customerData as any).sdNumber;

    try {
        const docRef = await addDoc(collection(firestore, 'customers'), customerData);
        
        logActivity({
          firestore,
          user,
          action: 'create',
          entityType: 'Customer',
          entityId: docRef.id,
          details: `Created new customer: ${values.firstName} ${values.lastName}`
        });

        toast({
            title: 'Customer Added',
            description: `Successfully added ${values.firstName} ${values.lastName}.`,
        });
        onFinished();
    } catch (error) {
        console.error("Error adding customer:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not add customer.',
        });
    } finally {
        setIsSubmitting(false);
    }
  }

  const isUploading = isUploadingFront || isUploadingBack;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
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
            </div>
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
             <FormField
              control={form.control}
              name="idType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ID Type</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select ID type" />
                      </SelectTrigger>
                    </FormControl>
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
                  <FormControl>
                    <Input placeholder="Enter ID number" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="tin"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>TIN</FormLabel>
                  <FormControl>
                    <Input placeholder="Taxpayer ID Number" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="sdNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>SD Number</FormLabel>
                  <FormControl>
                    <Input placeholder="Initial SD#" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <Card>
                <CardHeader className="p-4"><CardTitle className="text-base">ID Image (Front)</CardTitle></CardHeader>
                <CardContent className="p-4 space-y-2">
                    <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                        {imagePreviewFront ? (
                            <Image src={imagePreviewFront} alt="ID front preview" fill className="rounded-md object-cover" />
                        ) : (
                            <span className="text-sm text-muted-foreground">No Image</span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 justify-center">
                        <Input 
                        type="file" 
                        ref={fileInputFrontRef} 
                        onChange={(e) => handleFileSelect(e, 'front')} 
                        className="hidden" 
                        accept="image/png, image/jpeg"
                        />
                        <Button type="button" variant="outline" onClick={() => fileInputFrontRef.current?.click()} disabled={isUploadingFront}>
                            {isUploadingFront ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                            {imagePreviewFront ? 'Change' : 'Upload'}
                        </Button>
                        <IdCaptureDialog onImageCapture={(dataUrl) => handleUpload(dataUrl, 'front')} isUploading={isUploadingFront} />
                    </div>
                </CardContent>
            </Card>
             <Card>
                <CardHeader className="p-4"><CardTitle className="text-base">ID Image (Back)</CardTitle></CardHeader>
                <CardContent className="p-4 space-y-2">
                    <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                        {imagePreviewBack ? (
                            <Image src={imagePreviewBack} alt="ID back preview" fill className="rounded-md object-cover" />
                        ) : (
                            <span className="text-sm text-muted-foreground">No Image</span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 justify-center">
                        <Input 
                        type="file" 
                        ref={fileInputBackRef} 
                        onChange={(e) => handleFileSelect(e, 'back')} 
                        className="hidden" 
                        accept="image/png, image/jpeg"
                        />
                        <Button type="button" variant="outline" onClick={() => fileInputBackRef.current?.click()} disabled={isUploadingBack}>
                            {isUploadingBack ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                            {imagePreviewBack ? 'Change' : 'Upload'}
                        </Button>
                        <IdCaptureDialog onImageCapture={(dataUrl) => handleUpload(dataUrl, 'back')} isUploading={isUploadingBack} />
                    </div>
                </CardContent>
            </Card>
        </div>
        <DialogFooter>
          <Button type="submit" disabled={isSubmitting || isUploading} className="w-full">
              {(isSubmitting || isUploading) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Customer
          </Button>
        </DialogFooter>
      </form>
    </Form>
  )
}

export function AddCustomerDialog() {
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
      <DialogTrigger asChild>
        <Button className="w-full md:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Add Customer
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl w-full">
        <DialogHeader>
          <DialogTitle>Add New Customer</DialogTitle>
          <DialogDescription>
            Fill out the form below to add a new customer to the system.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 max-h-[80vh] overflow-y-auto pr-2">
          <AddCustomerForm onFinished={() => setIsFormOpen(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
