
'use client';

import { useState, useEffect, useMemo } from 'react';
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
import Link from 'next/link';
import { Textarea } from '../ui/textarea';

const fullSchema = z.object({
  customerName: z.string().min(1, 'Customer name is required.'),
  address: z.string().optional(),
  phoneNumber: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
  date: z.string().min(1, 'Date is required.'),
  district: z.string().min(1, 'District is required.'),
  sdNumber: z.string().min(1, 'SD Number is required.'),
  amountDwt: z.coerce.number().positive('Amount must be positive.'),
  priceDwt: z.coerce.number().positive('Price must be positive.'),
  total: z.coerce.number(),
  g: z.coerce.number().optional(),
  r: z.coerce.number().optional(),
  t: z.coerce.number().optional(),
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
}

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

export function SimplifiedTransactionForm({ customers, areCustomersLoading, companyProfile }: SimplifiedTransactionFormProps) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customerNameInput, setCustomerNameInput] = useState('');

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
      g: 0,
      r: 0,
      t: 0,
      address: '',
      phoneNumber: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sdNumber: ''
    },
  });
  
  const formData = useWatch({ control: form.control });

  // Define the master list of all possible steps
  const allSteps: Step[] = [
    { id: 'customer', name: "Customer's Name?", field: 'customerName' },
    { id: 'address', name: "Customer's Address?", field: 'address' },
    { id: 'idNumber', name: "Customer's ID Number?", field: 'idNumber' },
    { id: 'tin', name: "Customer's TIN?", field: 'tin' },
    { id: 'date', name: 'Transaction Date?', field: 'date' },
    { id: 'district', name: 'District?', field: 'district' },
    { id: 'sdNumber', name: 'SD Number?', field: 'sdNumber' },
    { id: 'amountDwt', name: 'Amount (DWT)?', field: 'amountDwt' },
    { id: 'priceDwt', name: 'Price per DWT?', field: 'priceDwt' },
    { id: 'review', name: 'Review', field: 'customerName' }, // dummy field
  ];

  // Dynamically generate the steps for the current flow
  const steps = useMemo(() => {
    const baseFlow: Step[] = [
      allSteps.find(s => s.id === 'customer')!,
      allSteps.find(s => s.id === 'date')!,
      allSteps.find(s => s.id === 'district')!,
      allSteps.find(s => s.id === 'sdNumber')!,
      allSteps.find(s => s.id === 'amountDwt')!,
      allSteps.find(s => s.id === 'priceDwt')!,
      allSteps.find(s => s.id === 'review')!,
    ];

    if (isNewCustomer) {
      // Insert new customer steps after the 'customer' step
      const customerStepIndex = baseFlow.findIndex(s => s.id === 'customer');
      const newCustomerSteps = [
        allSteps.find(s => s.id === 'address')!,
        allSteps.find(s => s.id === 'idNumber')!,
        allSteps.find(s => s.id === 'tin')!,
      ].filter(Boolean) as Step[];
      if (customerStepIndex !== -1) {
          baseFlow.splice(customerStepIndex + 1, 0, ...newCustomerSteps);
      }
    }
    return baseFlow;
  }, [isNewCustomer]);
  
  const currentStep = steps[currentStepIndex];

  useEffect(() => {
    const subscription = form.watch((values, { name }) => {
        if (name === 'amountDwt' || name === 'priceDwt') {
            const amountDwt = parseFloat(String(values.amountDwt) || '0');
            const priceDwt = parseFloat(String(values.priceDwt) || '0');
            const newTotal = parseFloat((amountDwt * priceDwt).toFixed(2));
            if (newTotal !== values.total) {
                form.setValue('total', newTotal);
                
                const g = newTotal * 1.075;
                const r = g * 0.05;
                const t = g * 0.025;
                form.setValue('g', parseFloat(g.toFixed(2)));
                form.setValue('r', parseFloat(r.toFixed(2)));
                form.setValue('t', parseFloat(t.toFixed(2)));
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
        // Reset fields for new customer, but keep the name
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
    // For the customer step, we just need to know if there's a name to proceed.
    // The blur event will handle the logic of setting new/existing customer.
    const fieldToValidate = currentStep.id === 'customer' ? 'customerName' : currentStep.field;
    const isValid = await form.trigger(fieldToValidate);

    if (isValid && currentStepIndex < steps.length - 1) {
      if (currentStep.id === 'customer') {
          handleCustomerSearch(customerNameInput);
      }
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
    if (currentStep.id === 'review') {
        return (
            <Card>
              <CardHeader><CardTitle>Review & Submit</CardTitle><CardDescription>Please review the transaction details before submitting.</CardDescription></CardHeader>
              <CardContent className="space-y-4 text-lg">
                <div className="p-4 border rounded-md space-y-3">
                  <div className="flex justify-between"><span className="text-muted-foreground">Customer:</span><span className="font-medium">{formData.customerName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Date:</span><span className="font-medium">{formData.date}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">District:</span><span className="font-medium">{formData.district}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">SD Number:</span><span className="font-medium">{formData.sdNumber}</span></div>
                  <Separator />
                  <div className="flex justify-between"><span className="text-muted-foreground">Amount DWT:</span><span className="font-medium">{formData.amountDwt}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Price DWT:</span><span className="font-medium">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(formData.priceDwt || 0)}</span></div>
                  <Separator />
                  <div className="flex justify-between text-2xl"><span className="text-muted-foreground">Total:</span><span className="font-bold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(formData.total || 0)}</span></div>
                </div>
              </CardContent>
            </Card>
        )
    }

    let inputType = "text";
    if (['amountDwt', 'priceDwt'].includes(currentStep.field)) {
        inputType = "number";
    }

    let inputComponent;
    const fieldName = currentStep.field as FieldName;

    if (currentStep.id === 'customer') {
        inputComponent = (
            <FormField
                control={form.control}
                name="customerName"
                render={({ field }) => (
                    <Input
                      {...field}
                      value={customerNameInput}
                      onChange={(e) => setCustomerNameInput(e.target.value)}
                      placeholder="Start typing..."
                      list="customer-suggestions"
                      className="text-2xl h-16 max-w-lg text-center"
                    />
                )}
            />
        );
    } else if (currentStep.id === 'sdNumber' && existingCustomer) {
        inputComponent = (
             <div className="flex items-center gap-2 max-w-lg mx-auto">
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
    } else if (['amountDwt', 'priceDwt'].includes(currentStep.id)) {
        inputComponent = (
             <FormField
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
    } else {
         inputComponent = (
            <FormField
                control={form.control}
                name={fieldName}
                render={({ field }) => (
                    <Input
                        {...field}
                        type={inputType}
                        className="text-2xl h-16 max-w-lg text-center"
                    />
                )}
            />
        );
    }

    return (
        <div className="flex flex-col items-center justify-center min-h-[300px] w-full space-y-8 text-center">
            <FormLabel className="text-3xl font-semibold">{currentStep.name}</FormLabel>
            <FormControl>
                {inputComponent}
            </FormControl>
             <datalist id="customer-suggestions">
                {customers?.map(c => <option key={c.id} value={c.name} />)}
            </datalist>
            <FormMessage>{form.formState.errors[fieldName]?.message}</FormMessage>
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
            {currentStepIndex < steps.length - 1 ? (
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

    