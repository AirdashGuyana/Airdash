
'use client';

import { useState, useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { collection, doc, setDoc, serverTimestamp, arrayUnion, updateDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Loader2, ArrowLeft, ArrowRight, Wallet, User, FileText, Check } from 'lucide-react';
import { format } from 'date-fns';
import { CalculatorDialog } from '../calculator-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { PlusCircle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Separator } from '../ui/separator';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Link from 'next/link';
import { Textarea } from '../ui/textarea';


const STEPS = [
  { id: 'customer', name: 'Customer', icon: User },
  { id: 'details', name: 'Details', icon: FileText },
  { id: 'financials', name: 'Financials', icon: Wallet },
  { id: 'review', name: 'Review', icon: Check },
];

const customerSchema = z.object({
  customerName: z.string().min(1, 'Customer name is required.'),
  address: z.string().optional(),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
});

const detailsSchema = z.object({
  date: z.string().min(1, 'Date is required.'),
  district: z.string().min(1, 'District is required.'),
  sdNumber: z.string().min(1, 'SD Number is required.'),
});

const financialsSchema = z.object({
  amountDwt: z.coerce.number().positive('Amount must be positive.'),
  priceDwt: z.coerce.number().positive('Price must be positive.'),
  total: z.coerce.number(),
  purity: z.coerce.number().optional(),
  usRate: z.coerce.number().optional(),
  er: z.coerce.number().optional(),
  g: z.coerce.number().optional(),
  r: z.coerce.number().optional(),
  t: z.coerce.number().optional(),
  wetWeight: z.coerce.number().optional(),
  dryWeight: z.coerce.number().optional(),
  beforeSmelt: z.coerce.number().optional(),
});


const fullSchema = customerSchema.merge(detailsSchema).merge(financialsSchema);

interface SimplifiedTransactionFormProps {
  customers: Customer[];
  areCustomersLoading: boolean;
  companyProfile: CompanyProfile | null;
}

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

export function SimplifiedTransactionForm({ customers, areCustomersLoading, companyProfile }: SimplifiedTransactionFormProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const form = useForm<z.infer<typeof fullSchema>>({
    resolver: zodResolver(fullSchema),
    mode: 'onChange',
     defaultValues: {
      customerName: '',
      date: format(new Date(), 'dd.MM.yyyy'),
      district: '2',
      amountDwt: 0,
      priceDwt: 0,
      total: 0,
      purity: 0,
      usRate: 0,
      er: 210,
      g: 0,
      r: 0,
      t: 0,
      wetWeight: 0,
      dryWeight: 0,
      beforeSmelt: 0,
    },
  });

  const formData = useWatch({ control: form.control });
  
  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      if (type !== 'change' || !name) return;
      
      let newTotal: number | null = null;

      // Update total if amount or price changes
      if (name === 'amountDwt' || name === 'priceDwt') {
        const amountDwt = parseFloat(String(values.amountDwt) || '0');
        const priceDwt = parseFloat(String(values.priceDwt) || '0');
        if (amountDwt > 0 && priceDwt > 0) {
          newTotal = parseFloat((amountDwt * priceDwt).toFixed(2));
          if (newTotal !== values.total) {
            form.setValue('total', newTotal, { shouldValidate: true });
          }
        }
      }

      // Determine the total to use for tax calculation
      const totalForTaxes = newTotal !== null ? newTotal : parseFloat(String(values.total) || '0');

      // Update taxes if total has changed (or was just changed)
      if (name === 'amountDwt' || name === 'priceDwt' || name === 'total') {
        if (totalForTaxes > 0) {
            const g = totalForTaxes * 1.075;
            const r = g * 0.05;
            const t = g * 0.025;

            // Use getValues to avoid stale closures and be safer
            if (Math.abs(g - (form.getValues('g') || 0)) > 0.01) form.setValue('g', parseFloat(g.toFixed(2)));
            if (Math.abs(r - (form.getValues('r') || 0)) > 0.01) form.setValue('r', parseFloat(r.toFixed(2)));
            if (Math.abs(t - (form.getValues('t') || 0)) > 0.01) form.setValue('t', parseFloat(t.toFixed(2)));
        } else {
            if (form.getValues('g') !== 0) form.setValue('g', 0);
            if (form.getValues('r') !== 0) form.setValue('r', 0);
            if (form.getValues('t') !== 0) form.setValue('t', 0);
        }
      }
      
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
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const handleCustomerSearch = (name: string) => {
    if (name && customers) {
      const formattedName = toTitleCase(name);
      const foundCustomer = customers.find(c => c.name.toLowerCase() === formattedName.toLowerCase());
      if (foundCustomer) {
        setIsNewCustomer(false);
        setExistingCustomer(foundCustomer);
        form.setValue('customerName', foundCustomer.name, { shouldValidate: true });
        form.setValue('address', foundCustomer.address, { shouldValidate: true });
        form.setValue('idType', foundCustomer.idType, { shouldValidate: true });
        form.setValue('idNumber', foundCustomer.idNumber, { shouldValidate: true });
        form.setValue('phoneNumber', foundCustomer.phoneNumber || '', { shouldValidate: true });
        form.setValue('tin', foundCustomer.tin, { shouldValidate: true });
        if (foundCustomer.sdNumbers && foundCustomer.sdNumbers.length > 0) {
          form.setValue('sdNumber', foundCustomer.sdNumbers[0], { shouldValidate: true });
        } else {
          form.setValue('sdNumber', '', { shouldValidate: true });
        }
      } else {
        setIsNewCustomer(true);
        setExistingCustomer(null);
        form.setValue('customerName', formattedName, { shouldValidate: true });
        form.setValue('address', '', { shouldValidate: true });
        form.setValue('phoneNumber', '', { shouldValidate: true });
        form.setValue('idType', 'ID', { shouldValidate: true });
        form.setValue('idNumber', '', { shouldValidate: true });
        form.setValue('tin', '', { shouldValidate: true });
        form.setValue('sdNumber', '', { shouldValidate: true });
      }
    } else if (!name) {
      setExistingCustomer(null);
      setIsNewCustomer(false);
    }
  };
  
   const handleAddNewSdNumber = async () => {
        if (!newSdNumber.trim() || !existingCustomer || !firestore) return;
        
        setIsAddingSd(true);
        const newSdNumberTrimmed = newSdNumber.trim();
        try {
            const customerRef = doc(firestore, 'customers', existingCustomer.id);
            await updateDoc(customerRef, { sdNumbers: arrayUnion(newSdNumberTrimmed) });
            setExistingCustomer(prev => {
                if (!prev) return null;
                const newSdNumbers = [...(prev.sdNumbers || []), newSdNumberTrimmed];
                return { ...prev, sdNumbers: newSdNumbers };
            });
            form.setValue('sdNumber', newSdNumberTrimmed, { shouldValidate: true });
            setNewSdNumber('');
            toast({ title: "SD Number Added" });
        } catch (error) {
            toast({ variant: 'destructive', title: "Error", description: "Failed to add SD number." });
        } finally {
            setIsAddingSd(false);
        }
    }

  const nextStep = async () => {
    let fieldsToValidate: (keyof z.infer<typeof fullSchema>)[];
    switch (currentStep) {
      case 0:
        fieldsToValidate = ['customerName'];
        break;
      case 1:
        fieldsToValidate = ['date', 'district', 'sdNumber'];
        break;
      case 2:
         fieldsToValidate = ['amountDwt', 'priceDwt'];
        break;
      default:
        fieldsToValidate = [];
    }
    const isValid = await form.trigger(fieldsToValidate);
    if (isValid && currentStep < STEPS.length - 1) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev + 1);
    }
  };
  
  const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : (names.length === 1 ? names[0].charAt(1).toUpperCase() : '');
    const uniqueId = Math.random().toString().slice(2, 8);
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };

  const onSubmit = async (values: z.infer<typeof fullSchema>) => {
    if (!firestore || !user) return;
    setIsSubmitting(true);
    
    let customerId = existingCustomer?.id;
    const formattedCustomerName = toTitleCase(values.customerName);

    try {
      if (isNewCustomer) {
        const accountNumber = generateAccountNumber(formattedCustomerName);
        const newCustomerId = doc(collection(firestore, 'customers')).id;
        const newCustomerData = {
          id: newCustomerId,
          name: formattedCustomerName,
          accountNumber,
          address: values.address || '',
          phoneNumber: values.phoneNumber || '',
          idType: values.idType || 'ID',
          idNumber: values.idNumber || '',
          tin: values.tin || '',
          sdNumbers: values.sdNumber ? [values.sdNumber] : [],
          createdAt: serverTimestamp(),
        };
        await setDoc(doc(firestore, 'customers', newCustomerId), newCustomerData);
        customerId = newCustomerId;
        logActivity({ firestore, user, action: 'create', entityType: 'Customer', entityId: customerId, details: `Created new customer: ${formattedCustomerName}` });
        toast({ title: 'Customer Added', description: `Successfully added ${formattedCustomerName}.`});
      }

      if (!customerId) {
        toast({ variant: 'destructive', title: 'Error', description: 'Customer not selected.' });
        setIsSubmitting(false);
        return;
      }
      
      const now = new Date();
      const transactionId = `VGT-${format(now, 'yyyyMMdd-HHmmss')}`;
      const transactionData = { ...values, id: transactionId, customerId, customerName: formattedCustomerName, createdAt: serverTimestamp(), isPrinted: false };
      await setDoc(doc(firestore, 'transactions', transactionId), transactionData);
      
      if (companyProfile?.enablePrintQueue) {
        await setDoc(doc(firestore, 'queues', 'print_queue'), { transactionIds: arrayUnion(transactionId) }, { merge: true });
      }

      logActivity({ firestore, user, action: 'create', entityType: 'Transaction', entityId: transactionId, details: `Created transaction for ${formattedCustomerName}` });
      toast({
        title: 'Transaction Added',
        description: `Transaction for ${formattedCustomerName} created.`,
        action: (
          <Button asChild variant="secondary" size="sm">
            <Link href={`/transactions/${transactionId}/print`} target="_blank">Print Receipt</Link>
          </Button>
        )
      });
      form.reset();
      setCustomerNameInput('');
      setExistingCustomer(null);
      setIsNewCustomer(false);
      setCurrentStep(0);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error', description: (e as Error).message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const progress = ((currentStep + 1) / STEPS.length) * 100;
  const uniqueSdNumbers = existingCustomer?.sdNumbers ? [...new Set(existingCustomer.sdNumbers)] : [];

  return (
    <div className="space-y-6">
      <Progress value={progress} className="w-full" />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {currentStep === 0 && (
            <Card>
              <CardHeader><CardTitle>Step 1: Customer</CardTitle><CardDescription>Find an existing customer or add a new one.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <FormItem>
                  <FormLabel>Customer Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Start typing to search or create..." list="customer-suggestions" value={customerNameInput} onChange={(e) => setCustomerNameInput(e.target.value)} onBlur={(e) => handleCustomerSearch(e.target.value)} />
                  </FormControl>
                  <datalist id="customer-suggestions">
                    {customers?.map(c => <option key={c.id} value={c.name} />)}
                  </datalist>
                </FormItem>
                {isNewCustomer && (
                  <div className="p-4 border rounded-md space-y-4">
                    <p className="text-sm font-medium text-destructive">New Customer: Please fill in the details below.</p>
                     <FormField control={form.control} name="address" render={({ field }) => (<FormItem><FormLabel>Address</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>)} />
                     <FormField control={form.control} name="idNumber" render={({ field }) => (<FormItem><FormLabel>ID Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                     <FormField control={form.control} name="tin" render={({ field }) => (<FormItem><FormLabel>TIN</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {currentStep === 1 && (
            <Card>
              <CardHeader><CardTitle>Step 2: Key Details</CardTitle><CardDescription>Enter the core transaction information.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <FormField control={form.control} name="date" render={({ field }) => (<FormItem><FormLabel>Date</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="district" render={({ field }) => (<FormItem><FormLabel>District</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                {existingCustomer ? (
                  <FormField control={form.control} name="sdNumber" render={({ field }) => (
                    <FormItem>
                      <FormLabel>SD Number</FormLabel>
                      <div className="flex items-center gap-2">
                        <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select an SD Number" /></SelectTrigger></FormControl><SelectContent>{uniqueSdNumbers.map(sd => (<SelectItem key={sd} value={sd}>{sd}</SelectItem>))}</SelectContent></Select>
                        <Popover><PopoverTrigger asChild><Button type="button" variant="outline" size="icon" className="shrink-0"><PlusCircle className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent className="w-auto p-2"><div className="flex gap-2"><Input placeholder="New SD#" value={newSdNumber} onChange={(e) => setNewSdNumber(e.target.value)} /><Button onClick={handleAddNewSdNumber} disabled={isAddingSd || !newSdNumber.trim()}>{isAddingSd ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}</Button></div></PopoverContent></Popover>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )} />
                ) : <FormField control={form.control} name="sdNumber" render={({ field }) => (<FormItem><FormLabel>SD Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />}
              </CardContent>
            </Card>
          )}

          {currentStep === 2 && (
            <Card>
              <CardHeader><CardTitle>Step 3: Financials</CardTitle><CardDescription>Enter the amounts for the transaction.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <FormField control={form.control} name="amountDwt" render={({ field }) => (<FormItem><FormLabel>Amount DWT</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="number" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(v) => form.setValue('amountDwt', v)} /></div></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="priceDwt" render={({ field }) => (<FormItem><FormLabel>Price DWT</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="number" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(v) => form.setValue('priceDwt', v)} /></div></FormControl><FormMessage /></FormItem>)} />
                <Separator />
                <div className="text-right">
                  <p className="text-sm text-muted-foreground">Calculated Total</p>
                  <p className="text-2xl font-bold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(formData.total || 0)}</p>
                </div>
                 <Accordion type="single" collapsible className="w-full">
                    <AccordionItem value="optional-details">
                        <AccordionTrigger>Optional Details & Calculations</AccordionTrigger>
                        <AccordionContent className="pt-4 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField control={form.control} name="usRate" render={({ field }) => (<FormItem><FormLabel>US Rate</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="number" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(v) => form.setValue('usRate', v)} /></div></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="er" render={({ field }) => (<FormItem><FormLabel>ER$</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="number" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(v) => form.setValue('er', v)} /></div></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <Separator />
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <FormField control={form.control} name="wetWeight" render={({ field }) => (<FormItem><FormLabel>Wet Weight</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="dryWeight" render={({ field }) => (<FormItem><FormLabel>Dry Weight</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="beforeSmelt" render={({ field }) => (<FormItem><FormLabel>Before Smelt</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            <Separator />
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <FormField control={form.control} name="purity" render={({ field }) => (<FormItem><FormLabel>Purity (%)</FormLabel><FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="g" render={({ field }) => (<FormItem><FormLabel>G$</FormLabel><FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="r" render={({ field }) => (<FormItem><FormLabel>R$</FormLabel><FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="t" render={({ field }) => (<FormItem><FormLabel>T$</FormLabel><FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} />
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
          )}

          {currentStep === 3 && (
            <Card>
              <CardHeader><CardTitle>Step 4: Review & Submit</CardTitle><CardDescription>Please review the transaction details before submitting.</CardDescription></CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="p-4 border rounded-md space-y-3">
                  <div className="flex justify-between"><span className="text-muted-foreground">Customer:</span><span className="font-medium">{formData.customerName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Date:</span><span className="font-medium">{formData.date}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">District:</span><span className="font-medium">{formData.district}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">SD Number:</span><span className="font-medium">{formData.sdNumber}</span></div>
                  <Separator />
                  <div className="flex justify-between"><span className="text-muted-foreground">Amount DWT:</span><span className="font-medium">{formData.amountDwt}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Price DWT:</span><span className="font-medium">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(formData.priceDwt || 0)}</span></div>
                  <Separator />
                  <div className="flex justify-between text-lg"><span className="text-muted-foreground">Total:</span><span className="font-bold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(formData.total || 0)}</span></div>
                   { (formData.usRate || formData.er || formData.purity) && <Separator /> }
                   { formData.usRate && <div className="flex justify-between"><span className="text-muted-foreground">US Rate:</span><span className="font-medium">{formData.usRate}</span></div> }
                   { formData.er && <div className="flex justify-between"><span className="text-muted-foreground">ER$:</span><span className="font-medium">{formData.er}</span></div> }
                   { formData.purity && <div className="flex justify-between"><span className="text-muted-foreground">Purity:</span><span className="font-medium">{formData.purity}%</span></div> }
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-between">
            {currentStep > 0 ? (
              <Button type="button" variant="outline" onClick={prevStep}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
            ) : <div />}
            {currentStep < STEPS.length - 1 ? (
              <Button type="button" onClick={nextStep}>Next<ArrowRight className="ml-2 h-4 w-4" /></Button>
            ) : (
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Add Transaction'}</Button>
            )}
          </div>
        </form>
      </Form>
    </div>
  );
}
