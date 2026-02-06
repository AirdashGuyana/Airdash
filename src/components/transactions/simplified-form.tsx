
'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import { Loader2, ArrowLeft, ArrowRight } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { CalculatorDialog } from '../calculator-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { PlusCircle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Separator } from '../ui/separator';
import Link from 'next/link';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../ui/accordion';

const fullSchema = z.object({
  customerName: z.string().min(1, { message: 'Customer name is required.' }),
  date: z.string().min(1, { message: 'A date is required.' }),
  district: z.string().min(1, { message: 'District is required.' }),
  amountDwt: z.coerce.number().min(0, { message: 'Amount must be a positive number.' }),
  grossDwt: z.coerce.number().min(0, { message: 'Gross DWT must be a positive number.' }),
  purity: z.coerce.number().min(0).optional(),
  total: z.coerce.number(),
  netDwt: z.coerce.number().optional(),
  er: z.coerce.number().min(0, { message: 'ER$ must be a positive number.' }),
  usRate: z.coerce.number().min(0.01, { message: 'US Rate is required and must be positive.' }),
  g: z.coerce.number().min(0, { message: 'G$ must be a positive number.' }),
  r: z.coerce.number().min(0, { message: 'R$ must be a positive number.' }),
  t: z.coerce.number().min(0, { message: 'T$ must be a positive number.' }),
  sdNumber: z.string().min(1, { message: 'An SD number is required.' }),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
  location: z.string().optional(),
  beforeSmelt: z.coerce.number().optional(),
  dryWeight: z.coerce.number().optional(),
  wetWeight: z.coerce.number().optional(),
});


type FieldName = keyof z.infer<typeof fullSchema>;

interface Step {
    id: string;
    name: string;
    field: FieldName;
}

interface SimplifiedTransactionFormProps {
  customers: Customer[];
  areCustomersLoading: boolean;
  companyProfile: CompanyProfile | null;
  locations: string[];
}

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

const allSteps: Step[] = [
    { id: 'customer', name: "Customer's Name?", field: 'customerName' },
    { id: 'address', name: "Customer's Address?", field: 'address' },
    { id: 'idNumber', name: "Customer's ID Number?", field: 'idNumber' },
    { id: 'tin', name: "Customer's TIN?", field: 'tin' },
    { id: 'location', name: "Location?", field: 'location' },
    { id: 'date', name: 'Transaction Date?', field: 'date' },
    { id: 'district', name: 'District?', field: 'district' },
    { id: 'sdNumber', name: 'SD Number?', field: 'sdNumber' },
    { id: 'amountDwt', name: 'Amount (DWT)?', field: 'amountDwt' },
    { id: 'grossDwt', name: 'Gross per DWT?', field: 'grossDwt' },
    { id: 'usRate', name: 'US Rate?', field: 'usRate' },
    { id: 'optional_gateway', name: 'Add optional weights or ER$?', field: 'customerName' },
    { id: 'wetWeight', name: 'Wet Weight?', field: 'wetWeight' },
    { id: 'dryWeight', name: 'Dry Weight?', field: 'dryWeight' },
    { id: 'beforeSmelt', name: 'Weight Before Smelt?', field: 'beforeSmelt' },
    { id: 'er', name: 'ER$?', field: 'er' },
    { id: 'review', name: 'Review', field: 'customerName' }, 
];

export function SimplifiedTransactionForm({ customers, areCustomersLoading, companyProfile, locations }: SimplifiedTransactionFormProps) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const form = useForm<z.infer<typeof fullSchema>>({
    resolver: zodResolver(fullSchema),
    mode: 'onChange',
     defaultValues: {
      customerName: '',
      date: format(new Date(), "d MMMM yyyy, h:mm a"),
      district: '2',
      amountDwt: 0,
      grossDwt: 0,
      purity: 0,
      total: 0,
      netDwt: 0,
      er: 210,
      usRate: 0,
      g: 0,
      r: 0,
      t: 0,
      address: '',
      phoneNumber: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      location: '',
      sdNumber: '',
      beforeSmelt: 0,
      dryWeight: 0,
      wetWeight: 0,
    },
  });
  
  const formData = useWatch({ control: form.control });

  const steps = useMemo(() => {
    const flow: Step[] = [
      allSteps.find(s => s.id === 'customer')!,
    ];

    if (isNewCustomer) {
      flow.push(
        allSteps.find(s => s.id === 'address')!,
        allSteps.find(s => s.id === 'idNumber')!,
        allSteps.find(s => s.id === 'tin')!,
        allSteps.find(s => s.id === 'location')!
      );
    } else if (existingCustomer && !existingCustomer.location) {
        flow.push(allSteps.find(s => s.id === 'location')!);
    }

    flow.push(
      allSteps.find(s => s.id === 'date')!,
      allSteps.find(s => s.id === 'district')!,
      allSteps.find(s => s.id === 'sdNumber')!,
      allSteps.find(s => s.id === 'amountDwt')!,
      allSteps.find(s => s.id === 'grossDwt')!,
      allSteps.find(s => s.id === 'usRate')!,
      allSteps.find(s => s.id === 'optional_gateway')!
    );
    
    if (showOptional) {
        flow.push(
            allSteps.find(s => s.id === 'wetWeight')!,
            allSteps.find(s => s.id === 'dryWeight')!,
            allSteps.find(s => s.id === 'beforeSmelt')!,
            allSteps.find(s => s.id === 'er')!
        );
    }
    
    flow.push(allSteps.find(s => s.id === 'review')!);
    
    return flow;
  }, [isNewCustomer, showOptional, existingCustomer]);

  const currentStep = steps[currentStepIndex];

  useEffect(() => {
    const timer = setInterval(() => {
      form.setValue('date', format(new Date(), "d MMMM yyyy, h:mm a"));
    }, 1000);

    return () => clearInterval(timer);
  }, [form]);
  
  useEffect(() => {
    const subscription = form.watch((values) => {
        // Main financial calculation
        const amountDwt = parseFloat(String(values.amountDwt) || '0');
        const grossDwt = parseFloat(String(values.grossDwt) || '0');
        let finalTotal = 0;
        
        if (amountDwt > 0 && grossDwt > 0) {
            const g = amountDwt * grossDwt;
            const r = g * 0.05;
            const t = g * 0.025;
            finalTotal = g - (r + t);
            
            form.setValue('g', parseFloat(g.toFixed(2)));
            form.setValue('r', parseFloat(r.toFixed(2)));
            form.setValue('t', parseFloat(t.toFixed(2)));
            form.setValue('total', parseFloat(finalTotal.toFixed(2)));
        } else {
            form.setValue('g', 0);
            form.setValue('r', 0);
            form.setValue('t', 0);
            form.setValue('total', 0);
        }
        
        // Purity Calculation (independent)
        const wetWeight = parseFloat(String(values.wetWeight) || '0');
        const dryWeight = parseFloat(String(values.dryWeight) || '0');
        if (wetWeight > 0 && dryWeight > 0) {
            const purity = (wetWeight / dryWeight) * 2307.454 - 2088.136;
            const finalPurity = Math.max(0, parseFloat(purity.toFixed(2)));
            if (Math.abs(finalPurity - (form.getValues('purity') || 0)) > 0.01) {
                form.setValue('purity', finalPurity, { shouldValidate: true });
            }
        } else {
            if (form.getValues('purity') !== 0) {
                form.setValue('purity', 0, { shouldValidate: true });
            }
        }

        // Net DWT Calculation
        if (amountDwt > 0) {
            const netDwt = finalTotal / amountDwt;
            form.setValue('netDwt', parseFloat(netDwt.toFixed(2)));
        } else {
            form.setValue('netDwt', 0);
        }
    });
    return () => subscription.unsubscribe();
}, [form]);


  const handleCustomerChange = (name: string) => {
    setCustomerNameInput(name);
    if (!name) {
      setExistingCustomer(null);
      setIsNewCustomer(false);
      form.setValue('customerName', '', { shouldValidate: true });
      return;
    }

    const formattedName = toTitleCase(name);
    form.setValue('customerName', formattedName, { shouldValidate: true });

    const foundCustomer = customers.find(c => c.name.toLowerCase() === formattedName.toLowerCase());
    if (foundCustomer) {
      setIsNewCustomer(false);
      setExistingCustomer(foundCustomer);
      form.setValue('address', foundCustomer.address, { shouldValidate: true });
      form.setValue('idType', foundCustomer.idType, { shouldValidate: true });
      form.setValue('idNumber', foundCustomer.idNumber, { shouldValidate: true });
      form.setValue('phoneNumber', foundCustomer.phoneNumber || '', { shouldValidate: true });
      form.setValue('tin', foundCustomer.tin, { shouldValidate: true });
      form.setValue('location', foundCustomer.location || '', { shouldValidate: true });
      if (foundCustomer.sdNumbers && foundCustomer.sdNumbers.length > 0) {
        form.setValue('sdNumber', foundCustomer.sdNumbers[0], { shouldValidate: true });
      } else {
        form.setValue('sdNumber', '', { shouldValidate: true });
      }
    } else {
      setIsNewCustomer(true);
      setExistingCustomer(null);
      form.setValue('address', '', { shouldValidate: true });
      form.setValue('phoneNumber', '', { shouldValidate: true });
      form.setValue('idType', 'ID', { shouldValidate: true });
      form.setValue('idNumber', '', { shouldValidate: true });
      form.setValue('tin', '', { shouldValidate: true });
      form.setValue('location', '', { shouldValidate: true });
      form.setValue('sdNumber', '', { shouldValidate: true });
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
                const newSdNumbers = [...(prev?.sdNumbers || []), newSdNumberTrimmed];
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
        if (currentStep.id === 'optional_gateway') {
            setCurrentStepIndex(prev => prev + 1);
            return;
        }

        const isValid = await form.trigger(currentStep.field);
        if (isValid && currentStepIndex < steps.length - 1) {
            setCurrentStepIndex(prev => prev + 1);
        }
    };

  const prevStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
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
        if (!values.address || !values.idNumber || !values.tin) {
            toast({ variant: 'destructive', title: 'Missing Information', description: 'Address, ID Number, and TIN are required for new customers.'})
            setIsSubmitting(false);
            return;
        }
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
          location: values.location || '',
          sdNumbers: values.sdNumber ? [values.sdNumber] : [],
          createdAt: serverTimestamp(),
        };
        await setDoc(doc(firestore, 'customers', newCustomerId), newCustomerData);
        customerId = newCustomerId;
        logActivity({ firestore, user, action: 'create', entityType: 'Customer', entityId: customerId, details: `Created new customer: ${formattedCustomerName}` });
        toast({ title: 'Customer Added', description: `Successfully added ${formattedCustomerName}.`});
      } else if (existingCustomer && values.location && !existingCustomer.location) {
         await updateDoc(doc(firestore, 'customers', existingCustomer.id), { location: values.location });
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
      setExistingCustomer(null);
      setIsNewCustomer(false);
      setCustomerNameInput('');
      setCurrentStepIndex(0);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error', description: (e as Error).message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const progress = ((currentStepIndex + 1) / steps.length) * 100;
  const uniqueSdNumbers = existingCustomer?.sdNumbers ? [...new Set(existingCustomer.sdNumbers)] : [];

  const renderCurrentStep = () => {
    if (!currentStep) return null;

    if (currentStep.id === 'optional_gateway') {
        return (
            <div key={currentStep.id} className="flex flex-col items-center justify-center min-h-[300px] w-full space-y-8 text-center">
                <h2 className="text-3xl font-semibold">{currentStep.name}</h2>
                <div className="flex gap-4">
                    <Button type="button" size="lg" onClick={() => { setShowOptional(true); nextStep(); }}>Yes, add details</Button>
                    <Button type="button" size="lg" variant="outline" onClick={() => { setShowOptional(false); nextStep(); }}>No, skip to review</Button>
                </div>
            </div>
        )
    }
    
    if (currentStep.id === 'review') {
        const formatCurrency = (amount?: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);
        return (
            <Card key={currentStep.id}>
              <CardHeader><CardTitle>Review & Submit</CardTitle><CardDescription>Please review the transaction details before submitting.</CardDescription></CardHeader>
              <CardContent className="space-y-4 text-lg">
                <div className="p-4 border rounded-md space-y-3">
                  <div className="flex justify-between"><span className="text-muted-foreground">Customer:</span><span className="font-medium">{formData.customerName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Date:</span><span className="font-medium">{formData.date}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">District:</span><span className="font-medium">{formData.district}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">SD Number:</span><span className="font-medium">{formData.sdNumber}</span></div>
                  <Separator />
                  <div className="flex justify-between"><span className="text-muted-foreground">Amount DWT:</span><span className="font-medium">{formData.amountDwt}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Gross DWT:</span><span className="font-medium">{formatCurrency(formData.grossDwt)}</span></div>
                  <Separator />
                  <div className="flex justify-between text-2xl"><span className="text-muted-foreground">Total:</span><span className="font-bold">{formatCurrency(formData.total)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Net DWT:</span><span className="font-medium">{formData.netDwt?.toFixed(2) || '0.00'}</span></div>
                </div>
                <Accordion type="single" collapsible>
                    <AccordionItem value="optional-details">
                        <AccordionTrigger>View Optional Details & Calculations</AccordionTrigger>
                        <AccordionContent>
                            <div className="p-2 space-y-2 text-base">
                               <div className="flex justify-between"><span className="text-muted-foreground">Wet Weight:</span><span className="font-medium">{formData.wetWeight || 'N/A'}</span></div>
                               <div className="flex justify-between"><span className="text-muted-foreground">Dry Weight:</span><span className="font-medium">{formData.dryWeight || 'N/A'}</span></div>
                               <div className="flex justify-between"><span className="text-muted-foreground">Before Smelt:</span><span className="font-medium">{formData.beforeSmelt || 'N/A'}</span></div>
                               <div className="flex justify-between"><span className="text-muted-foreground">Purity:</span><span className="font-medium">{formData.purity?.toFixed(2) || '0.00'}%</span></div>
                               <Separator className="my-2" />
                               <div className="flex justify-between"><span className="text-muted-foreground">US Rate:</span><span className="font-medium">{formatCurrency(formData.usRate)}</span></div>
                               <div className="flex justify-between"><span className="text-muted-foreground">ER$:</span><span className="font-medium">{formatCurrency(formData.er)}</span></div>
                               <Separator className="my-2" />
                               <div className="flex justify-between"><span className="text-muted-foreground">G$:</span><span className="font-medium">{formatCurrency(formData.g)}</span></div>
                               <div className="flex justify-between"><span className="text-muted-foreground">R$ (5%):</span><span className="font-medium">{formatCurrency(formData.r)}</span></div>
                               <div className="flex justify-between"><span className="text-muted-foreground">T$ (2.5%):</span><span className="font-medium">{formatCurrency(formData.t)}</span></div>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
        )
    }

    let inputType: "text" | "number" | "textarea" = "text";
    if (['amountDwt', 'grossDwt', 'wetWeight', 'dryWeight', 'beforeSmelt', 'usRate', 'er'].includes(currentStep.field)) {
        inputType = "number";
    }
    if (currentStep.id === 'address') {
        inputType = "textarea";
    }

    let inputComponent;
    const fieldName = currentStep.field as FieldName;

    if (currentStep.id === 'customer') {
        inputComponent = (
             <Input
              key={currentStep.id} // Forces re-mount
              value={customerNameInput}
              onChange={(e) => handleCustomerChange(e.target.value)}
              placeholder="Start typing..."
              list="customer-suggestions"
              className="text-2xl h-16 max-w-lg text-center"
              autoComplete="off"
            />
        );
    } else if (currentStep.id === 'sdNumber' && existingCustomer) {
        inputComponent = (
             <div className="flex items-center gap-2 max-w-lg mx-auto" key={currentStep.id}>
                <FormField
                    control={form.control}
                    name="sdNumber"
                    render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                                <SelectTrigger className="text-2xl h-16">
                                    <SelectValue placeholder="Select SD Number" />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                {uniqueSdNumbers.map(sd => (<SelectItem key={sd} value={sd}>{sd}</SelectItem>))}
                            </SelectContent>
                        </Select>
                    )}
                />
                <Popover>
                    <PopoverTrigger asChild>
                        <Button type="button" variant="outline" size="icon" className="h-16 w-16 shrink-0"><PlusCircle className="h-8 w-8" /></Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-2">
                        <div className="flex gap-2">
                            <Input placeholder="New SD#" value={newSdNumber} onChange={(e) => setNewSdNumber(e.target.value)} />
                            <Button onClick={handleAddNewSdNumber} disabled={isAddingSd || !newSdNumber.trim()}>{isAddingSd ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}</Button>
                        </div>
                    </PopoverContent>
                </Popover>
            </div>
        )
    } else if (['amountDwt', 'grossDwt', 'wetWeight', 'dryWeight', 'beforeSmelt', 'usRate', 'er'].includes(currentStep.id)) {
        inputComponent = (
             <FormField
                key={currentStep.id}
                control={form.control}
                name={fieldName}
                render={({ field }) => (
                    <div className="flex items-center gap-2 max-w-lg mx-auto">
                        <Input
                            {...field}
                            type={inputType}
                            className="text-2xl h-16 text-center"
                            onChange={e => field.onChange(e.target.value)}
                        />
                        <CalculatorDialog
                            initialValue={field.value as number}
                            onConfirm={(v) => form.setValue(fieldName, v, { shouldValidate: true })}
                        />
                    </div>
                )}
            />
        )
    } else if (inputType === 'textarea') {
         inputComponent = (
            <FormField
                key={currentStep.id}
                control={form.control}
                name={fieldName}
                render={({ field }) => (
                   <Textarea 
                     {...field}
                     className="text-2xl h-32 max-w-lg text-center"
                   />
                )}
            />
        );
    } else {
         inputComponent = (
            <FormField
                key={currentStep.id}
                control={form.control}
                name={fieldName}
                render={({ field }) => (
                    <Input
                        {...field}
                        type={inputType}
                        className="text-2xl h-16 max-w-lg text-center"
                        list={fieldName === 'location' ? 'location-suggestions' : undefined}
                    />
                )}
            />
        );
    }

    return (
        <div key={currentStep.id} className="flex flex-col items-center justify-center min-h-[300px] w-full space-y-8 text-center">
            <h2 className="text-3xl font-semibold">{currentStep.name}</h2>
            <FormControl>
                {inputComponent}
            </FormControl>
             <datalist id="customer-suggestions">
                {customers?.map(c => <option key={c.id} value={c.name} />)}
            </datalist>
            <datalist id="location-suggestions">
                {locations?.map(loc => <option key={loc} value={loc} />)}
            </datalist>
            <div className="h-5">
              <FormMessage>{form.formState.errors[fieldName]?.message}</FormMessage>
            </div>
        </div>
    );
  }

  return (
    <div className="space-y-8">
      <Progress value={progress} className="w-full" />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          
          {renderCurrentStep()}

          <div className="flex justify-between items-center pt-8">
            {currentStepIndex > 0 ? (
              <Button type="button" size="lg" variant="outline" onClick={prevStep}><ArrowLeft className="mr-2 h-5 w-5" />Back</Button>
            ) : <div />}
            {currentStep.id !== 'review' ? (
              <Button type="button" size="lg" onClick={nextStep}>Next<ArrowRight className="ml-2 h-5 w-5" /></Button>
            ) : (
              <Button type="submit" size="lg" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : 'Add Transaction'}</Button>
            )}
          </div>
        </form>
      </Form>
    </div>
  );
}
