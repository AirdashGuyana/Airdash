'use client';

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
import { useEffect, useState, useRef } from 'react';
import { Loader2, PlusCircle, Upload, Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { addDoc, collection, serverTimestamp, updateDoc, doc, arrayUnion, setDoc } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { logActivity } from '@/lib/activity-log';
import { IdCaptureDialog } from '@/components/customers/id-capture-dialog';
import { CalculatorDialog } from '@/components/calculator-dialog';
import Image from 'next/image';
import { format } from 'date-fns';
import Link from 'next/link';

const transactionFormSchema = z.object({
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
  receiptUrl: z.string().optional(),
  sdNumber: z.string().min(1, { message: 'An SD number is required.' }),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  addressLot: z.string().optional(),
  addressStreet: z.string().optional(),
  addressTown: z.string().optional(),
  addressRegion: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
  location: z.string().optional(),
  idImageUrlFront: z.string().optional(),
  idImageUrlBack: z.string().optional(),
  beforeSmelt: z.coerce.number().optional(),
  dryWeight: z.coerce.number().optional(),
  wetWeight: z.coerce.number().optional(),
});

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

interface AdvancedTransactionFormProps {
  customers: Customer[];
  areCustomersLoading: boolean;
  companyProfile: CompanyProfile | null;
  locations: string[];
}

export function AdvancedTransactionForm({ customers, areCustomersLoading, companyProfile, locations }: AdvancedTransactionFormProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const isCalculatingRef = useRef(false);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isUploadingId, setIsUploadingId] = useState(false);

  const [capturedReceiptImage, setCapturedReceiptImage] = useState<string | null>(null);
  const [capturedIdImageFront, setCapturedIdImageFront] = useState<string | null>(null);
  const [capturedIdImageBack, setCapturedIdImageBack] = useState<string | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');
  
  const receiptFileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<z.infer<typeof transactionFormSchema>>({
    resolver: zodResolver(transactionFormSchema),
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
      phoneNumber: '',
      address: '',
      addressLot: '',
      addressStreet: '',
      addressTown: '',
      addressRegion: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      location: '',
      sdNumber: '',
      receiptUrl: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
      beforeSmelt: 0,
      dryWeight: 0,
      wetWeight: 0,
    },
  });

  useEffect(() => {
    const timer = setInterval(() => {
      form.setValue('date', format(new Date(), "d MMMM yyyy, h:mm a"));
    }, 1000);

    return () => clearInterval(timer);
  }, [form]);
  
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
            form.setValue('netDwt', parseFloat(calculatedNet.toFixed(2)));
          } else {
            form.setValue('netDwt', 0);
          }
        } else if (name === 'netDwt') {
          if (netDwt > 0) {
            const calculatedGross = netDwt / 0.925;
            form.setValue('grossDwt', parseFloat(calculatedGross.toFixed(2)));
          } else {
            form.setValue('grossDwt', 0);
          }
        }

        // Recalculate G, R, T, Total using latest values
        const currentGrossDwt = name === 'netDwt' ? (netDwt > 0 ? netDwt / 0.925 : 0) : grossDwt;
        if (amountDwt > 0 && currentGrossDwt > 0) {
          const g = amountDwt * currentGrossDwt;
          const r = g * 0.05;
          const t = g * 0.025;
          const finalTotal = g - (r + t);
          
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
      } finally {
        isCalculatingRef.current = false;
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
        form.setValue('customerName', foundCustomer.name);
        form.setValue('address', foundCustomer.address);
        form.setValue('addressLot', foundCustomer.addressStructured?.lot || '');
        form.setValue('addressStreet', foundCustomer.addressStructured?.street || '');
        form.setValue('addressTown', foundCustomer.addressStructured?.town || '');
        form.setValue('addressRegion', foundCustomer.addressStructured?.region || '');
        form.setValue('idType', foundCustomer.idType);
        form.setValue('idNumber', foundCustomer.idNumber);
        form.setValue('phoneNumber', foundCustomer.phoneNumber || '');
        form.setValue('tin', foundCustomer.tin);
        form.setValue('location', foundCustomer.location || '');
        if (foundCustomer.sdNumbers && foundCustomer.sdNumbers.length > 0) {
          form.setValue('sdNumber', foundCustomer.sdNumbers[0]);
        } else {
          form.setValue('sdNumber', '');
        }
        form.setValue('idImageUrlFront', foundCustomer.idImageUrlFront || '');
        setCapturedIdImageFront(foundCustomer.idImageUrlFront || null);
        form.setValue('idImageUrlBack', foundCustomer.idImageUrlBack || '');
        setCapturedIdImageBack(foundCustomer.idImageUrlBack || null);
      } else {
        setIsNewCustomer(true);
        setExistingCustomer(null);
        form.setValue('customerName', formattedName);
        form.reset({
            ...form.getValues(),
            customerName: formattedName,
            address: '',
            addressLot: '',
            addressStreet: '',
            addressTown: '',
            addressRegion: '',
            phoneNumber: '',
            idType: 'ID',
            idNumber: '',
            tin: '',
            location: '',
            sdNumber: '',
            idImageUrlFront: '',
            idImageUrlBack: '',
        });
        setCapturedIdImageFront(null);
        setCapturedIdImageBack(null);
      }
    } else if (!name) {
      setExistingCustomer(null);
      setIsNewCustomer(false);
    }
  };
  
  const handleReceiptFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    handleReceiptUpload(file);
  };
  
  const handleReceiptUpload = async (file: File) => {
      setIsUploadingReceipt(true);
      try {
          const formData = new FormData();
          formData.append('file', file);

          const response = await fetch('/api/upload-receipt', { method: 'POST', body: formData });
          if (!response.ok) throw new Error('Failed to upload.');
          const { publicUrl } = await response.json();
          
          form.setValue('receiptUrl', publicUrl);
          setCapturedReceiptImage(publicUrl);

          toast({ title: 'Success', description: `Receipt uploaded.` });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
          setCapturedReceiptImage(null);
      } finally {
          setIsUploadingReceipt(false);
      }
  };
    
  const handleIdCaptureComplete = async (images: { front: string, back: string }) => {
      setIsUploadingId(true);
      const uploadImage = async (dataUrl: string) => {
          const arrayBuffer = await (await fetch(dataUrl)).arrayBuffer();
          const blob = new Blob([arrayBuffer], { type: 'image/jpeg' });
          const formData = new FormData();
          formData.append('file', blob, 'captured-id.jpg');
          const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
          if (!response.ok) throw new Error('Failed to upload ID image.');
          const { publicUrl } = await response.json();
          return publicUrl;
      };

      try {
          const [frontUrl, backUrl] = await Promise.all([
              uploadImage(images.front),
              uploadImage(images.back)
          ]);
          
          form.setValue('idImageUrlFront', frontUrl);
          setCapturedIdImageFront(frontUrl);
          form.setValue('idImageUrlBack', backUrl);
          setCapturedIdImageBack(backUrl);

          if (existingCustomer && firestore) {
              const customerRef = doc(firestore, 'customers', existingCustomer.id);
              await updateDoc(customerRef, { idImageUrlFront: frontUrl, idImageUrlBack: backUrl });
              setExistingCustomer(prev => prev ? { ...prev, idImageUrlFront: frontUrl, idImageUrlBack: backUrl } : null);
          }

          toast({ title: 'Upload Complete', description: 'Both ID images have been captured and uploaded.' });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
      } finally {
          setIsUploadingId(false);
      }
  };
    
  const handleAddNewSdNumber = async () => {
      if (!newSdNumber.trim() || !existingCustomer || !firestore) return;
      
      setIsAddingSd(true);
      const newSdNumberTrimmed = newSdNumber.trim();
      try {
          const customerRef = doc(firestore, 'customers', existingCustomer.id);
          await updateDoc(customerRef, {
              sdNumbers: arrayUnion(newSdNumberTrimmed)
          });
          
          setExistingCustomer(prev => {
              if (!prev) return null;
              const newSdNumbers = [...(prev.sdNumbers || []), newSdNumberTrimmed];
              return { ...prev, sdNumbers: newSdNumbers };
          });

          form.setValue('sdNumber', newSdNumberTrimmed);
          setNewSdNumber('');
          toast({ title: "SD Number Added", description: `Added ${newSdNumberTrimmed} to ${existingCustomer.name}` });
      } catch (error) {
          toast({ variant: 'destructive', title: "Error", description: "Failed to add SD number." });
      } finally {
          setIsAddingSd(false);
      }
  }
  
  const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : '';
    const uniqueId = Math.random().toString().slice(2, 8); // 6-digit random number
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };

  async function onSubmit(values: z.infer<typeof transactionFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    let customerId = existingCustomer?.id;
    const formattedCustomerName = toTitleCase(values.customerName);

    try {
        if (isNewCustomer) {
            const accountNumber = generateAccountNumber(formattedCustomerName);
            const newCustomerId = doc(collection(firestore, 'customers')).id;
            let compiledAddress = '';
            if (values.addressLot?.trim()) {
                compiledAddress += `Lot ${values.addressLot.trim()}, `;
            }
            compiledAddress += `${values.addressStreet?.trim() || ''}, ${values.addressTown?.trim() || ''}, Region ${values.addressRegion?.trim() || ''}`;

            const newCustomerData: Partial<Customer> & { id: string } = {
                id: newCustomerId,
                name: formattedCustomerName,
                accountNumber: accountNumber,
                address: compiledAddress,
                addressStructured: {
                    lot: values.addressLot?.trim() || '',
                    street: values.addressStreet?.trim() || '',
                    town: values.addressTown?.trim() || '',
                    region: values.addressRegion?.trim() || '',
                },
                phoneNumber: values.phoneNumber,
                idType: values.idType,
                idNumber: values.idNumber,
                tin: values.tin,
                location: values.location,
                sdNumbers: values.sdNumber ? [values.sdNumber] : [],
                createdAt: serverTimestamp(),
                idImageUrlFront: values.idImageUrlFront,
                idImageUrlBack: values.idImageUrlBack,
            };

            for (const key in newCustomerData) {
                if (newCustomerData[key as keyof typeof newCustomerData] === undefined) {
                    delete newCustomerData[key as keyof typeof newCustomerData];
                }
            }
            
            const customerDocRef = doc(firestore, 'customers', newCustomerId);
            await setDoc(customerDocRef, newCustomerData);
            customerId = newCustomerId;

            logActivity({
              firestore,
              user,
              action: 'create',
              entityType: 'Customer',
              entityId: customerId,
              details: `Created new customer via transaction form: ${formattedCustomerName}`
            });

            toast({
                title: 'Customer Added',
                description: `Successfully added new customer ${formattedCustomerName}.`,
            });
        } else if (existingCustomer) {
            const customerRef = doc(firestore, 'customers', existingCustomer.id);
            const updates: Partial<Customer> = {};
            if (values.phoneNumber && values.phoneNumber !== existingCustomer.phoneNumber) {
                updates.phoneNumber = values.phoneNumber;
            }
            if (values.location && !existingCustomer.location) {
                updates.location = values.location;
            }
            if (Object.keys(updates).length > 0) {
                await updateDoc(customerRef, updates);
                if (updates.phoneNumber) toast({ title: "Contact Number Updated", description: `Updated phone for ${existingCustomer.name}.` });
                if (updates.location) {
                    setExistingCustomer(prev => prev ? { ...prev, location: values.location } : null);
                    toast({ title: "Location Added", description: `Saved location for ${existingCustomer.name}.` });
                }
            }
        }
        
        if (!customerId) {
             toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Could not determine customer. Please select or create one.',
            });
            setIsSubmitting(false);
            return;
        }

        const now = new Date();
        const transactionId = `VGT-${format(now, 'yyyyMMdd-HHmmss')}`;

        let compiledAddress = '';
        if (isNewCustomer) {
            if (values.addressLot?.trim()) {
                compiledAddress += `Lot ${values.addressLot.trim()}, `;
            }
            compiledAddress += `${values.addressStreet?.trim() || ''}, ${values.addressTown?.trim() || ''}, Region ${values.addressRegion?.trim() || ''}`;
        }

        const transactionData: Omit<Transaction, 'id'> & { id: string } = {
            id: transactionId,
            customerId: customerId,
            customerName: formattedCustomerName,
            address: existingCustomer?.address || compiledAddress || values.address || '',
            addressStructured: existingCustomer?.addressStructured || (values.addressStreet ? {
                lot: values.addressLot?.trim() || '',
                street: values.addressStreet?.trim() || '',
                town: values.addressTown?.trim() || '',
                region: values.addressRegion?.trim() || '',
            } : null),
            idType: existingCustomer?.idType || values.idType || 'ID',
            idNumber: existingCustomer?.idNumber || values.idNumber || '',
            tin: existingCustomer?.tin || values.tin || '',
            location: values.location || existingCustomer?.location || '',
            phoneNumber: values.phoneNumber || '',
            sdNumber: values.sdNumber,
            date: values.date,
            district: values.district,
            amountDwt: values.amountDwt,
            grossDwt: values.grossDwt,
            purity: values.purity,
            total: values.total,
            er: values.er,
            usRate: values.usRate,
            g: values.g,
            r: values.r,
            t: values.t,
            createdAt: serverTimestamp(),
            receiptUrl: values.receiptUrl || '',
            isPrinted: false,
            beforeSmelt: values.beforeSmelt,
            dryWeight: values.dryWeight,
            wetWeight: values.wetWeight,
        };
        
        const txRef = doc(firestore, 'transactions', transactionId);
        await setDoc(txRef, transactionData);

        if (companyProfile?.enablePrintQueue) {
            const queueRef = doc(firestore, 'queues', 'print_queue');
            await setDoc(queueRef, {
                transactionIds: arrayUnion(transactionId)
            }, { merge: true });
        }
        
        logActivity({
          firestore,
          user,
          action: 'create',
          entityType: 'Transaction',
          entityId: transactionId,
          details: `Created transaction for ${formattedCustomerName} totaling $${values.total}`
        });

        toast({
          title: 'Transaction Added',
          description: companyProfile?.enablePrintQueue
            ? `Transaction for ${formattedCustomerName} sent to print queue.`
            : `Transaction for ${formattedCustomerName} created successfully.`,
          action: (
             <Button asChild variant="secondary" size="sm">
                <Link href={`/transactions/${transactionId}/print`} target="_blank">
                    Print Receipt
                </Link>
            </Button>
          )
        });
        form.reset();
        setCustomerNameInput('');
        setCapturedReceiptImage(null);
        setCapturedIdImageFront(null);
        setCapturedIdImageBack(null);
        setIsNewCustomer(false);
        setExistingCustomer(null);

    } catch(error) {
         toast({
            variant: 'destructive',
            title: 'Error',
            description: (error as Error).message || 'Could not create transaction.',
        });
    } finally {
        setIsSubmitting(false);
    }
  }

  const isLoading = areCustomersLoading;
  const isUploading = isUploadingReceipt || isUploadingId;
  const isButtonDisabled = isSubmitting || areCustomersLoading || (!existingCustomer && !isNewCustomer && !customerNameInput) || isUploading;
  const uniqueSdNumbers = existingCustomer?.sdNumbers ? [...new Set(existingCustomer.sdNumbers)] : [];

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <datalist id="location-suggestions">
          {locations?.map(loc => <option key={loc} value={loc} />)}
        </datalist>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6">
          <div className="space-y-6">
             <FormItem>
                <FormLabel>Customer Name</FormLabel>
                <FormControl>
                    <Input 
                      placeholder="Start typing to search or create..." 
                      list="customer-suggestions"
                      value={customerNameInput}
                      onChange={(e) => setCustomerNameInput(e.target.value)}
                      onBlur={(e) => handleCustomerSearch(e.target.value)}
                    />
                </FormControl>
                <datalist id="customer-suggestions">
                    {customers?.map(c => <option key={c.id} value={c.name} />)}
                </datalist>
                <FormMessage />
              </FormItem>
               <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 5 July 2024, 3:45 PM" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
          </div>
           <div className="space-y-6">
               <FormField
                  control={form.control}
                  name="district"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>District</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Paramaribo" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {existingCustomer ? (
                    <FormField
                        control={form.control}
                        name="sdNumber"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>SD Number</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select an SD Number" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {uniqueSdNumbers.map(sd => (
                                                <SelectItem key={sd} value={sd}>{sd}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button type="button" variant="outline" size="icon" className="shrink-0">
                                                <PlusCircle className="h-4 w-4" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-2">
                                            <div className="flex gap-2">
                                                <Input
                                                    placeholder="New SD#"
                                                    value={newSdNumber}
                                                    onChange={(e) => setNewSdNumber(e.target.value)}
                                                />
                                                <Button onClick={handleAddNewSdNumber} disabled={isAddingSd || !newSdNumber.trim()}>
                                                    {isAddingSd ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
                                                </Button>
                                            </div>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                                <FormMessage />
                            </FormItem>
                        )}
                        />
                ) : (
                    !isNewCustomer && customerNameInput ? <FormItem><FormLabel>SD Number</FormLabel><Skeleton className="h-10 w-full"/></FormItem> : null
                )}
           </div>
        </div>

        {(existingCustomer || isNewCustomer) && (
            <Accordion type="single" collapsible defaultValue="item-1" className="w-full">
                <AccordionItem value="item-1">
                    <AccordionTrigger>
                        <p className="text-sm font-medium text-foreground">Customer Details</p>
                    </AccordionTrigger>
                    <AccordionContent>
                        <div className="space-y-4 pt-4">
                            {isNewCustomer ? (
                              <>
                                  <FormField control={form.control} name="phoneNumber" render={({ field }) => (<FormItem><FormLabel>Contact Number</FormLabel><FormControl><Input placeholder="e.g. 592-123-4567" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                  <div className="flex flex-wrap gap-4">
                                      <FormField control={form.control} name="addressLot" render={({ field }) => (<FormItem className="w-20 shrink-0"><FormLabel>Lot #</FormLabel><FormControl><Input placeholder="12" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                      <FormField control={form.control} name="addressStreet" render={({ field }) => (<FormItem className="flex-1 min-w-[150px]"><FormLabel>Street Name</FormLabel><FormControl><Input placeholder="Main St" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                      <FormField control={form.control} name="addressTown" render={({ field }) => (<FormItem className="flex-1 min-w-[150px]"><FormLabel>Town / Village</FormLabel><FormControl><Input placeholder="Mahdia" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                      <FormField control={form.control} name="addressRegion" render={({ field }) => (<FormItem className="w-24 shrink-0"><FormLabel>Region</FormLabel><FormControl><Input placeholder="8" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                      <FormField control={form.control} name="idType" render={({ field }) => (<FormItem><FormLabel>ID Type</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select ID type" /></SelectTrigger></FormControl><SelectContent><SelectItem value="ID">ID</SelectItem><SelectItem value="PASSPORT">Passport</SelectItem><SelectItem value="DRIVERS">Driver's License</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                                      <FormField control={form.control} name="idNumber" render={({ field }) => (<FormItem><FormLabel>ID Number</FormLabel><FormControl><Input placeholder="Enter ID number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                      <FormField control={form.control} name="tin" render={({ field }) => (<FormItem><FormLabel>TIN</FormLabel><FormControl><Input placeholder="Taxpayer ID Number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                      <FormField
                                          control={form.control}
                                          name="location"
                                          render={({ field }) => (
                                              <FormItem>
                                                  <FormLabel>Location</FormLabel>
                                                  <FormControl><Input placeholder="e.g. Mining District, Georgetown" {...field} list="location-suggestions" /></FormControl>
                                                  <FormMessage />
                                              </FormItem>
                                          )}
                                      />
                                  </div>
                                   <FormField control={form.control} name="sdNumber" render={({ field }) => (<FormItem><FormLabel>SD Number</FormLabel><FormControl><Input placeholder="Initial SD#" {...field} /></FormControl><FormMessage /></FormItem>)} />
                              </>
                            ) : (
                                <>
                                  {existingCustomer && !existingCustomer.phoneNumber && (
                                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (<FormItem><FormLabel>Add Contact Number</FormLabel><FormControl><Input placeholder="e.g. 592-123-4567" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                  )}
                                  {existingCustomer && !existingCustomer.location && (
                                    <FormField
                                        control={form.control}
                                        name="location"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Location</FormLabel>
                                                <FormControl><Input placeholder="e.g. Mining District, Georgetown" {...field} list="location-suggestions" /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                  )}
                                </>
                              )
                            }
                            <div>
                                <FormLabel>ID Images</FormLabel>
                                <div className="grid grid-cols-2 gap-4 mt-2">
                                    <div className="space-y-2"><p className="text-xs font-medium text-muted-foreground">Front</p><div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">{capturedIdImageFront ? (<Image src={capturedIdImageFront} alt="ID front preview" fill className="rounded-md object-cover" />) : (<span className="text-sm text-muted-foreground">No Image</span>)}</div></div>
                                    <div className="space-y-2"><p className="text-xs font-medium text-muted-foreground">Back</p><div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">{capturedIdImageBack ? (<Image src={capturedIdImageBack} alt="ID back preview" fill className="rounded-md object-cover" />) : (<span className="text-sm text-muted-foreground">No Image</span>)}</div></div>
                                </div>
                                <IdCaptureDialog onCaptureComplete={handleIdCaptureComplete} isUploading={isUploadingId}><Button type="button" variant="outline" className="w-full mt-2" disabled={isUploadingId}>{isUploadingId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}Capture / Update ID Images</Button></IdCaptureDialog>
                            </div>
                        </div>
                    </AccordionContent>
                </AccordionItem>
            </Accordion>
        )}
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
             <FormField control={form.control} name="amountDwt" render={({ field }) => (<FormItem><FormLabel>Amount DWT</FormLabel><FormControl><div className="flex gap-2"><Input type="number" placeholder="0.00" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('amountDwt', val)} /></div></FormControl><FormMessage /></FormItem>)} />
             <FormField control={form.control} name="grossDwt" render={({ field }) => (<FormItem><FormLabel>Gross DWT</FormLabel><FormControl><div className="flex gap-2"><Input type="number" placeholder="0.00" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('grossDwt', val)} /></div></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="purity" render={({ field }) => (<FormItem><FormLabel>Purity (%)</FormLabel><FormControl><Input type="number" placeholder="0.0" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} />
             <FormField control={form.control} name="total" render={({ field }) => (<FormItem><FormLabel>Total</FormLabel><FormControl><Input type="number" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} />
             <FormField control={form.control} name="netDwt" render={({ field }) => (<FormItem><FormLabel>Net DWT</FormLabel><FormControl><div className="flex gap-2"><Input type="number" placeholder="0.00" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('netDwt', val)} /></div></FormControl><FormMessage /></FormItem>)} />
        </div>

        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="item-2"><AccordionTrigger><p className="text-sm font-medium text-foreground">Additional Weights (Optional)</p></AccordionTrigger><AccordionContent><div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4"><FormField control={form.control} name="wetWeight" render={({ field }) => (<FormItem><FormLabel>Wet Weight</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} /><FormField control={form.control} name="dryWeight" render={({ field }) => (<FormItem><FormLabel>Dry Weight</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} /><FormField control={form.control} name="beforeSmelt" render={({ field }) => (<FormItem><FormLabel>Before Smelt</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} /></div></AccordionContent></AccordionItem>
          <AccordionItem value="item-3"><AccordionTrigger>Tax Calculation</AccordionTrigger><AccordionContent><div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-6 pt-4"><FormField control={form.control} name="usRate" render={({ field }) => (<FormItem><FormLabel>US Rate</FormLabel><FormControl><div className="flex gap-2"><Input type="number" placeholder="0.00" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('usRate', val)} /></div></FormControl><FormMessage /></FormItem>)} /><FormField control={form.control} name="er" render={({ field }) => (<FormItem><FormLabel>ER$</FormLabel><FormControl><div className="flex gap-2"><Input type="number" placeholder="0.00" {...field} /><CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('er', val)} /></div></FormControl><FormMessage /></FormItem>)} /><FormField control={form.control} name="g" render={({ field }) => (<FormItem><FormLabel>G$ (Gross)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} /><FormField control={form.control} name="r" render={({ field }) => (<FormItem><FormLabel>R$ (5%)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} /><FormField control={form.control} name="t" render={({ field }) => (<FormItem><FormLabel>T$ (2.5%)</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/></FormControl><FormMessage /></FormItem>)} /></div></AccordionContent></AccordionItem>
        </Accordion>
        
        <div className="space-y-2"><FormLabel>Attach Receipt</FormLabel><div className="flex items-center gap-4"><Input type="file" ref={receiptFileInputRef} onChange={handleReceiptFileSelect} className="hidden" accept="image/png, image/jpeg" /><Button type="button" variant="outline" onClick={() => receiptFileInputRef.current?.click()} disabled={isUploadingReceipt}>{isUploadingReceipt ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}{capturedReceiptImage ? 'Change Receipt' : 'Attach Receipt'}</Button>{capturedReceiptImage && (<div className="flex items-center gap-2"><Image src={capturedReceiptImage} alt="Receipt preview" width={80} height={45} className="rounded-md object-cover" /><span className="text-sm text-muted-foreground">Receipt attached.</span></div>)}</div></div>

        <div className="flex justify-end">
            <Button type="submit" disabled={isButtonDisabled}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Add Transaction
            </Button>
        </div>
      </form>
    </Form>
  )
}
