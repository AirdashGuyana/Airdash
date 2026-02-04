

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
import { useState } from 'react';
import { Loader2, Plus, Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { addDoc, collection, serverTimestamp, setDoc, doc } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import Image from 'next/image';
import { logActivity } from '@/lib/activity-log';
import { IdCaptureDialog } from './id-capture-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

const customerFormSchema = z.object({
  name: z.string().min(1, { message: 'Name is required.' }),
  address: z.string().min(5, { message: 'Address is required.' }),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']),
  idNumber: z.string().min(1, { message: 'ID number is required.' }),
  tin: z.string().min(1, { message: 'TIN is required.' }),
  sdNumber: z.string().min(1, { message: 'SD# is required.' }),
  sourceOfGold: z.string().optional(),
  idImageUrlFront: z.string().optional(),
  idImageUrlBack: z.string().optional(),
});

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

function AddCustomerForm({ onFinished }: { onFinished: () => void }) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const { user } = useUser();
  const [isUploading, setIsUploading] = useState(false);
  const [imagePreviewFront, setImagePreviewFront] = useState<string | null>(null);
  const [imagePreviewBack, setImagePreviewBack] = useState<string | null>(null);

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
      sourceOfGold: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
    },
  });
  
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
  
  const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : '';
    const uniqueId = Math.random().toString().slice(2, 8); // 6-digit random number
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };

  async function onSubmit(values: z.infer<typeof customerFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    const formattedName = toTitleCase(values.name);
    const accountNumber = generateAccountNumber(formattedName);

    const customerData = {
      ...values,
      name: formattedName,
      accountNumber,
      sourceOfGold: values.sourceOfGold,
      sdNumbers: values.sdNumber ? [values.sdNumber] : [],
      createdAt: serverTimestamp(),
      idImageUrlFront: values.idImageUrlFront || '',
      idImageUrlBack: values.idImageUrlBack || '',
    };
    delete (customerData as any).sdNumber;

    try {
        const newCustomerId = doc(collection(firestore, 'customers')).id;
        const customerDocRef = doc(firestore, 'customers', newCustomerId);

        await setDoc(customerDocRef, { ...customerData, id: newCustomerId });
        
        logActivity({
          firestore,
          user,
          action: 'create',
          entityType: 'Customer',
          entityId: newCustomerId,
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
              name="sourceOfGold"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Source of Gold</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Mining, Inheritance, etc." {...field} />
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

        <Card>
            <CardHeader className="p-4"><CardTitle className="text-base">ID Images (Front & Back)</CardTitle></CardHeader>
            <CardContent className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                        {imagePreviewFront ? (
                            <Image src={imagePreviewFront} alt="ID front preview" fill className="rounded-md object-cover" />
                        ) : (
                            <span className="text-sm text-muted-foreground">Front</span>
                        )}
                    </div>
                    <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                        {imagePreviewBack ? (
                            <Image src={imagePreviewBack} alt="ID back preview" fill className="rounded-md object-cover" />
                        ) : (
                            <span className="text-sm text-muted-foreground">Back</span>
                        )}
                    </div>
                </div>
                <IdCaptureDialog 
                    onCaptureComplete={handleCaptureComplete}
                    isUploading={isUploading}
                >
                    <Button type="button" variant="outline" className="w-full" disabled={isUploading}>
                        {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                        Capture ID Card
                    </Button>
                </IdCaptureDialog>
            </CardContent>
        </Card>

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

export function AddCustomerDialog({ children }: { children?: React.ReactNode }) {
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
      <DialogTrigger asChild>
        {children || (
            <Button className="w-full md:w-auto">
                <Plus className="mr-2 h-4 w-4" />
                Add Customer
            </Button>
        )}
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
