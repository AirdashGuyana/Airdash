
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
import { useRef, useState, useEffect } from 'react';
import { Camera, Loader2, Plus, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import Image from 'next/image';
import { logActivity } from '@/lib/activity-log';
import { IdCaptureDialog } from './id-capture-dialog';

const customerFormSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  address: z.string().min(5, { message: 'Address is required.' }),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']),
  idNumber: z.string().min(1, { message: 'ID number is required.' }),
  tin: z.string().min(1, { message: 'TIN is required.' }),
  sdNumber: z.string().min(1, { message: 'SD# is required.' }),
  idImageUrl: z.string().optional(),
});

function AddCustomerForm({ onFinished }: { onFinished: () => void }) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const { user } = useUser();
  const [isUploading, setIsUploading] = useState(false);

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  const form = useForm<z.infer<typeof customerFormSchema>>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      name: '',
      address: '',
      phoneNumber: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sdNumber: '',
      idImageUrl: '',
    },
  });

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
        setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    handleUpload(file);
  };
  
  const handleUpload = async (file: File | string) => {
    setIsUploading(true);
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
        
        setImagePreview(publicUrl);
        form.setValue('idImageUrl', publicUrl);
        toast({ title: 'Success', description: 'ID image uploaded.' });
    } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        setImagePreview(null);
    } finally {
        setIsUploading(false);
    }
  };
  
  const capitalizeWords = (str: string) => {
    if (!str) return '';
    return str.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
  };

  async function onSubmit(values: z.infer<typeof customerFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    const formattedName = capitalizeWords(values.name);

    const customerData = {
      ...values,
      name: formattedName,
      sdNumbers: values.sdNumber ? [values.sdNumber] : [],
      createdAt: serverTimestamp(),
      idImageUrl: values.idImageUrl || '',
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
          details: `Created new customer: ${formattedName}`
        });

        toast({
            title: 'Customer Added',
            description: `Successfully added ${formattedName}.`,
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

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-4">
            <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
                <FormItem>
                <FormLabel>Full Name</FormLabel>
                <FormControl>
                    <Input placeholder="e.g. John Doe" {...field} />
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

        <div className="space-y-2">
            <FormLabel>Attach ID Image</FormLabel>
             <div className="relative aspect-[16/9] w-full max-w-sm mx-auto rounded-lg border bg-muted flex items-center justify-center">
                {imagePreview ? (
                    <Image src={imagePreview} alt="ID preview" fill className="rounded-md object-cover" />
                ) : (
                    <span className="text-sm text-muted-foreground">No Image</span>
                )}
            </div>
            <div className="flex items-center gap-2 justify-center">
                <Input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileSelect} 
                  className="hidden" 
                  accept="image/png, image/jpeg"
                />
                <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
                    {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                    {imagePreview ? 'Change' : 'Upload'}
                </Button>
                <IdCaptureDialog onImageCapture={(dataUrl) => {
                    setImagePreview(dataUrl);
                    handleUpload(dataUrl);
                }} isUploading={isUploading} />
            </div>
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
      <DialogContent className="max-w-md w-full">
        <DialogHeader>
          <DialogTitle>Add New Customer</DialogTitle>
          <DialogDescription>
            Fill out the form below to add a new customer to the system.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <AddCustomerForm onFinished={() => setIsFormOpen(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
