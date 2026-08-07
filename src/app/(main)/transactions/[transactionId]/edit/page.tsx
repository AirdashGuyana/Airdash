
'use client';

import {
  Card,
  CardContent,
  CardDescription,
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
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useEffect, useState, useRef } from 'react';
import { Loader2, Save, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Transaction } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { logActivity } from '@/lib/activity-log';
import { Separator } from '@/components/ui/separator';

const transactionFormSchema = z.object({
  date: z.string().min(1, { message: 'A date is required.'}),
  district: z.string().min(1, { message: 'District is required.' }),
  amountDwt: z.coerce.number().min(0),
  grossDwt: z.coerce.number().min(0),
  purity: z.coerce.number().min(0).optional(),
  total: z.coerce.number(),
  netDwt: z.coerce.number().optional(),
  er: z.coerce.number().min(0),
  usRate: z.coerce.number().min(0.01, { message: 'US Rate is required and must be positive.' }),
  g: z.coerce.number().min(0),
  r: z.coerce.number().min(0),
  t: z.coerce.number().min(0),
  beforeSmelt: z.coerce.number().optional(),
  dryWeight: z.coerce.number().optional(),
  wetWeight: z.coerce.number().optional(),
});

type TransactionFormData = z.infer<typeof transactionFormSchema>;

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

export default function EditTransactionPage() {
  const { transactionId } = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user } = useUser();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const isCalculatingRef = useRef(false);

  const transactionRef = useMemoFirebase(() => {
    if (!firestore || !transactionId) return null;
    return doc(firestore, 'transactions', transactionId as string);
  }, [firestore, transactionId]);

  const { data: transaction, isLoading: isTransactionLoading } = useDoc<Transaction>(transactionRef);

  const form = useForm<TransactionFormData>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      date: '',
      district: '',
      amountDwt: 0,
      grossDwt: 0,
      purity: 0,
      total: 0,
      netDwt: 0,
      er: 0,
      usRate: 0,
      g: 0,
      r: 0,
      t: 0,
      beforeSmelt: 0,
      dryWeight: 0,
      wetWeight: 0,
    },
  });

  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      if (type !== 'change' || !name || isCalculatingRef.current) return;
      
      // Purity Calculation (independent)
      if (name === 'wetWeight' || name === 'dryWeight') {
        const wetWeight = parseFloat(String(values.wetWeight) || '0');
        const dryWeight = parseFloat(String(values.dryWeight) || '0');

        if (wetWeight > 0 && dryWeight > 0) {
            const purity = (wetWeight / dryWeight) * 2307.454 - 2088.136;
            const finalPurity = Math.max(0, parseFloat(purity.toFixed(2)));
            form.setValue('purity', finalPurity, { shouldValidate: true });
        } else {
            form.setValue('purity', 0, { shouldValidate: true });
        }
      }

      // Main financial calculation
      const amountDwt = parseFloat(String(values.amountDwt) || '0');
      const grossDwt = parseFloat(String(values.grossDwt) || '0');
      const netDwt = parseFloat(String(values.netDwt) || '0');

      isCalculatingRef.current = true;
      try {
        if (name === 'grossDwt') {
          if (grossDwt > 0) {
            const calculatedNet = grossDwt * 0.925;
            form.setValue('netDwt', parseFloat(calculatedNet.toFixed(2)), { shouldValidate: true });
          } else {
            form.setValue('netDwt', 0, { shouldValidate: true });
          }
        } else if (name === 'netDwt') {
          if (netDwt > 0) {
            const calculatedGross = netDwt / 0.925;
            form.setValue('grossDwt', parseFloat(calculatedGross.toFixed(2)), { shouldValidate: true });
          } else {
            form.setValue('grossDwt', 0, { shouldValidate: true });
          }
        }

        // Recalculate G, R, T, Total using latest values
        const currentGrossDwt = name === 'netDwt' ? (netDwt > 0 ? netDwt / 0.925 : 0) : grossDwt;
        if (amountDwt > 0 && currentGrossDwt > 0) {
          const g = amountDwt * currentGrossDwt;
          const r = g * 0.05;
          const t = g * 0.025;
          const finalTotal = g - (r + t);
          
          form.setValue('g', parseFloat(g.toFixed(2)), { shouldValidate: true });
          form.setValue('r', parseFloat(r.toFixed(2)), { shouldValidate: true });
          form.setValue('t', parseFloat(t.toFixed(2)), { shouldValidate: true });
          form.setValue('total', parseFloat(finalTotal.toFixed(2)), { shouldValidate: true });
        } else {
          form.setValue('g', 0, { shouldValidate: true });
          form.setValue('r', 0, { shouldValidate: true });
          form.setValue('t', 0, { shouldValidate: true });
          form.setValue('total', 0, { shouldValidate: true });
        }
      } finally {
        isCalculatingRef.current = false;
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);


  useEffect(() => {
    if (transaction) {
      let netDwt = 0;
      if (transaction.total > 0 && transaction.amountDwt > 0) {
        netDwt = transaction.total / transaction.amountDwt;
      }
      form.reset({
        date: transaction.date,
        district: transaction.district,
        amountDwt: transaction.amountDwt,
        grossDwt: transaction.grossDwt,
        purity: transaction.purity ?? 0,
        total: transaction.total,
        netDwt: parseFloat(netDwt.toFixed(2)),
        er: transaction.er,
        usRate: transaction.usRate,
        g: transaction.g,
        r: transaction.r,
        t: transaction.t,
        beforeSmelt: transaction.beforeSmelt ?? 0,
        dryWeight: transaction.dryWeight ?? 0,
        wetWeight: transaction.wetWeight ?? 0,
      });
    }
  }, [transaction, form]);

  async function onSubmit(values: TransactionFormData) {
    if (!firestore || !transactionRef) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is not available.' });
      return;
    }
    setIsSubmitting(true);
    try {
      const updatedData = {
        ...values,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(transactionRef, updatedData);

      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Transaction',
        entityId: transactionId as string,
        details: `Updated transaction for ${transaction?.customerName}`
      });

      toast({ title: 'Transaction Updated', description: 'Successfully updated transaction.' });
      router.push(`/customers/${transaction?.customerId}`);
    } catch (error) {
        console.error("Failed to update transaction:", error);
        toast({ variant: 'destructive', title: 'Update Failed', description: 'Could not update transaction details.' });
    } finally {
        setIsSubmitting(false);
    }
  }

  if (isTransactionLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Card>
          <CardHeader><Skeleton className="h-8 w-48" /></CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <Skeleton className="h-10 w-32" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!transaction) {
    return (
      <Card>
        <CardHeader><CardTitle>Transaction Not Found</CardTitle></CardHeader>
        <CardContent><p>The transaction you are looking for does not exist.</p></CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
       <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
                <Button onClick={() => router.back()} variant="outline" size="icon" className="h-9 w-9 shrink-0">
                <ArrowLeft className="h-5 w-5" />
                <span className="sr-only">Back</span>
                </Button>
                <div>
                <h1 className="text-2xl font-semibold md:text-3xl">Edit Transaction</h1>
                <p className="text-muted-foreground">For {toTitleCase(transaction.customerName)} on {transaction.date}</p>
                </div>
            </div>
            <div className="flex w-full md:w-auto justify-end gap-2">
                 <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
                <Button form="transaction-edit-form" type="submit" disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save Changes
                </Button>
            </div>
        </div>

          <Form {...form}>
            <form id="transaction-edit-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Transaction Details</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <FormField
                            control={form.control}
                            name="date"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Date</FormLabel>
                                <FormControl><Input {...field} /></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                            <FormField
                            control={form.control}
                            name="district"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>District</FormLabel>
                                <FormControl><Input {...field} /></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                            <FormField
                            control={form.control}
                            name="amountDwt"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Amount DWT</FormLabel>
                                <FormControl><Input type="number" {...field} /></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                            <FormField
                            control={form.control}
                            name="grossDwt"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Gross DWT</FormLabel>
                                <FormControl><Input type="number" {...field} /></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                            <FormField
                            control={form.control}
                            name="purity"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Purity (%)</FormLabel>
                                <FormControl><Input type="number" {...field} readOnly className="bg-muted" /></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                            <FormField
                            control={form.control}
                            name="total"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Total</FormLabel>
                                <FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                            />
                             <FormField
                              control={form.control}
                              name="netDwt"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Net DWT</FormLabel>
                                  <FormControl><Input type="number" {...field} /></FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                        </div>
                        <Separator />
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField
                                control={form.control}
                                name="wetWeight"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Wet Weight</FormLabel>
                                        <FormControl><Input type="number" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="dryWeight"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Dry Weight</FormLabel>
                                        <FormControl><Input type="number" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="beforeSmelt"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Before Smelt</FormLabel>
                                        <FormControl><Input type="number" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                </Card>

                <Accordion type="single" collapsible className="w-full">
                    <AccordionItem value="item-1">
                        <AccordionTrigger>
                            <h3 className="text-lg font-medium">Tax Calculation</h3>
                        </AccordionTrigger>
                        <AccordionContent>
                           <Card>
                                <CardContent className="pt-6">
                                     <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-6">
                                        <FormField
                                            control={form.control}
                                            name="er"
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>ER$</FormLabel>
                                                <FormControl><Input type="number" {...field} /></FormControl>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                            />
                                        <FormField
                                            control={form.control}
                                            name="usRate"
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>US Rate</FormLabel>
                                                <FormControl><Input type="number" {...field} /></FormControl>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                            />
                                            <FormField
                                            control={form.control}
                                            name="g"
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>G$ (Gross)</FormLabel>
                                                <FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                            />
                                            <FormField
                                            control={form.control}
                                            name="r"
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>R$ (5%)</FormLabel>
                                                <FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                            />
                                            <FormField
                                            control={form.control}
                                            name="t"
                                            render={({ field }) => (
                                                <FormItem>
                                                <FormLabel>T$ (2.5%)</FormLabel>
                                                <FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl>
                                                <FormMessage />
                                                </FormItem>
                                            )}
                                            />
                                    </div>
                                </CardContent>
                           </Card>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </form>
          </Form>
    </div>
  );
}
