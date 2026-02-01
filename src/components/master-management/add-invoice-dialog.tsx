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
import { Loader2, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { setDoc, doc, serverTimestamp, collection } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { logActivity } from '@/lib/activity-log';

const invoiceFormSchema = z.object({
  description: z.string().min(1, 'Description is required.'),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
});

function AddInvoiceForm({ onFinished, businessId }: { onFinished: () => void; businessId: string }) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const { user } = useUser();

  const form = useForm<z.infer<typeof invoiceFormSchema>>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      description: '',
      amount: 0,
    },
  });

  async function onSubmit(values: z.infer<typeof invoiceFormSchema>) {
    if (!firestore || !user) return;
    setIsSubmitting(true);
    
    const newInvoiceRef = doc(collection(firestore, `businesses/${businessId}/invoices`));

    try {
      const invoiceData = {
        ...values,
        id: newInvoiceRef.id,
        businessId,
        date: serverTimestamp(),
        status: 'unpaid',
      };

      await setDoc(newInvoiceRef, invoiceData);

      logActivity({
        firestore,
        user,
        action: 'create',
        entityType: 'Invoice',
        entityId: newInvoiceRef.id,
        details: `Created new invoice for business ID: ${businessId}`,
      });

      toast({ title: 'Invoice Created', description: `A new invoice has been added.` });
      onFinished();
    } catch (error) {
      console.error("Error adding invoice:", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not create invoice.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="e.g. System Upgrade to v2.0" {...field} /></FormControl><FormMessage /></FormItem>)} />
        <FormField control={form.control} name="amount" render={({ field }) => (<FormItem><FormLabel>Amount (USD)</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
        <DialogFooter>
          <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Invoice
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function AddInvoiceDialog({ businessId }: { businessId: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="mr-2 h-4 w-4" />New Invoice</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md w-full">
        <DialogHeader><DialogTitle>Create New Invoice</DialogTitle><DialogDescription>Add an invoice for additional services or upgrades.</DialogDescription></DialogHeader>
        <div className="py-4"><AddInvoiceForm onFinished={() => setIsOpen(false)} businessId={businessId} /></div>
      </DialogContent>
    </Dialog>
  );
}
