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
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { Calendar as LucideCalendar, Loader2, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { setDoc, doc, serverTimestamp, collection } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { logActivity } from '@/lib/activity-log';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Calendar } from '../ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { v4 as uuidv4 } from 'uuid';

const businessFormSchema = z.object({
  name: z.string().min(1, 'Business name is required.'),
  contactPerson: z.string().min(1, 'Contact person is required.'),
  email: z.string().email('Invalid email address.'),
  phone: z.string().min(1, 'Phone number is required.'),
  address: z.string().min(1, 'Address is required.'),
  purchaseDate: z.date({ required_error: 'A purchase date is required.'}),
  systemVersion: z.string().min(1, 'System version is required.'),
  amountPaid: z.coerce.number().min(1, 'Amount must be greater than 0.'),
  receiptNotes: z.string().optional(),
});

function AddBusinessForm({ onFinished }: { onFinished: () => void }) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const { user } = useUser();

  const form = useForm<z.infer<typeof businessFormSchema>>({
    resolver: zodResolver(businessFormSchema),
    defaultValues: {
        name: '',
        contactPerson: '',
        email: '',
        phone: '',
        address: '',
        purchaseDate: new Date(),
        systemVersion: '1.0.0',
        amountPaid: 0,
        receiptNotes: '',
    },
  });

  async function onSubmit(values: z.infer<typeof businessFormSchema>) {
    if (!firestore || !user) return;
    setIsSubmitting(true);
    
    const newBusinessId = doc(collection(firestore, 'businesses')).id;
    const licenseKey = uuidv4();

    try {
      const businessData = {
        ...values,
        id: newBusinessId,
        licenseKey,
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(firestore, 'businesses', newBusinessId), businessData);

      logActivity({
        firestore,
        user,
        action: 'create',
        entityType: 'Business',
        entityId: newBusinessId,
        details: `Created new client business: ${values.name}`,
      });

      toast({
        title: 'Business Added',
        description: `Successfully added ${values.name}.`,
      });
      onFinished();
    } catch (error) {
      console.error("Error adding business:", error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not add business.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Business Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
        <FormField control={form.control} name="contactPerson" render={({ field }) => (<FormItem><FormLabel>Contact Person</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField control={form.control} name="email" render={({ field }) => (<FormItem><FormLabel>Email</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="phone" render={({ field }) => (<FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
        </div>
        <FormField control={form.control} name="address" render={({ field }) => (<FormItem><FormLabel>Address</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField control={form.control} name="purchaseDate" render={({ field }) => (<FormItem className="flex flex-col"><FormLabel>Purchase Date</FormLabel><Popover modal={false}><PopoverTrigger asChild><FormControl><Button variant="outline" className={cn("pl-3 text-left font-normal", !field.value && "text-muted-foreground")}><LucideCalendar className="mr-2 h-4 w-4" />{field.value ? format(field.value, 'PPP') : <span>Pick a date</span>}</Button></FormControl></PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" selected={field.value} onSelect={field.onChange} disabled={(date) => date > new Date() || date < new Date('1900-01-01')} initialFocus /></PopoverContent></Popover><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="systemVersion" render={({ field }) => (<FormItem><FormLabel>System Version</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
        </div>
        <FormField control={form.control} name="amountPaid" render={({ field }) => (<FormItem><FormLabel>Amount Paid (USD)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
        <FormField control={form.control} name="receiptNotes" render={({ field }) => (<FormItem><FormLabel>Notes for Receipt</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />

        <DialogFooter>
          <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Business
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function AddBusinessDialog() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="w-full md:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Add Business
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl w-full">
        <DialogHeader>
          <DialogTitle>Add New Business Client</DialogTitle>
          <DialogDescription>
            Register a new business that has purchased the system.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 max-h-[80vh] overflow-y-auto pr-2">
          <AddBusinessForm onFinished={() => setIsOpen(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
