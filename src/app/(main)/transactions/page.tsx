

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
import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, PlusCircle, Printer, Upload, Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, serverTimestamp, addDoc, updateDoc, doc, arrayUnion, setDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DataTable } from '@/components/data-table';
import { allTransactionColumns } from './all-transaction-columns';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { logActivity } from '@/lib/activity-log';
import Link from 'next/link';
import { IdCaptureDialog } from '@/components/customers/id-capture-dialog';
import { CalculatorDialog } from '@/components/calculator-dialog';
import Image from 'next/image';
import { format } from 'date-fns';

const transactionFormSchema = z.object({
  customerName: z.string().min(1, { message: 'Customer name is required.' }),
  date: z.string().min(1, { message: 'A date is required.'}),
  district: z.string().min(1, { message: 'District is required.' }),
  amountDwt: z.coerce.number().min(0, { message: 'Amount must be a positive number.' }),
  priceDwt: z.coerce.number().min(0, { message: 'Price must be a positive number.' }),
  total: z.coerce.number(),
  er: z.coerce.number().min(0, { message: 'ER$ must be a positive number.' }),
  usRate: z.coerce.number().min(0, { message: 'US Rate must be a positive number.' }),
  g: z.coerce.number().min(0, { message: 'G$ must be a positive number.' }),
  r: z.coerce.number().min(0, { message: 'R$ must be a positive number.' }),
  t: z.coerce.number().min(0, { message: 'T$ must be a positive number.' }),
  receiptUrl: z.string().optional(),
  sdNumber: z.string().min(1, { message: 'An SD number is required.' }),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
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


export default function TransactionsPage() {
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isUploadingIdFront, setIsUploadingIdFront] = useState(false);
  const [isUploadingIdBack, setIsUploadingIdBack] = useState(false);

  const [capturedReceiptImage, setCapturedReceiptImage] = useState<string | null>(null);
  const [capturedIdImageFront, setCapturedIdImageFront] = useState<string | null>(null);
  const [capturedIdImageBack, setCapturedIdImageBack] = useState<string | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');
  
  const receiptFileInputRef = useRef<HTMLInputElement>(null);
  const idFrontFileInputRef = useRef<HTMLInputElement>(null);
  const idBackFileInputRef = useRef<HTMLInputElement>(null);


  const customersQuery = useMemoFirebase(() => {
    if (!firestore || isUserLoading) return null;
    return collection(firestore, 'customers');
  }, [firestore, isUserLoading]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'transactions');
  }, [firestore]);

  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);


  const form = useForm<z.infer<typeof transactionFormSchema>>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      customerName: '',
      date: format(new Date(), 'dd.MM.yyyy'),
      district: '2',
      amountDwt: 0,
      priceDwt: 0,
      total: 0,
      er: 210,
      usRate: 0,
      g: 0,
      r: 0,
      t: 0,
      phoneNumber: '',
      address: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sdNumber: '',
      receiptUrl: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
    },
  });
  
  const totalValue = form.watch('total');

  const handleCustomerSearch = (name: string) => {
    if (name && customers) {
      const formattedName = toTitleCase(name);
      const foundCustomer = customers.find(c => c.name.toLowerCase() === formattedName.toLowerCase());
      if (foundCustomer) {
        setIsNewCustomer(false);
        setExistingCustomer(foundCustomer);
        form.setValue('customerName', foundCustomer.name);
        form.setValue('address', foundCustomer.address);
        form.setValue('idType', foundCustomer.idType);
        form.setValue('idNumber', foundCustomer.idNumber);
        form.setValue('phoneNumber', foundCustomer.phoneNumber || '');
        form.setValue('tin', foundCustomer.tin);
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
            phoneNumber: '',
            idType: 'ID',
            idNumber: '',
            tin: '',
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

  useEffect(() => {
    if (totalValue > 0) {
      const g = totalValue + (totalValue * 0.075);
      const t = (g - totalValue) / 3;
      const r = t * 2;
      form.setValue('g', parseFloat(g.toFixed(2)));
      form.setValue('t', parseFloat(t.toFixed(2)));
      form.setValue('r', parseFloat(r.toFixed(2)));
    } else {
        form.setValue('g', 0);
        form.setValue('t', 0);
        form.setValue('r', 0);
    }
  }, [totalValue, form]);
  
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>, uploadType: 'receipt' | 'id-front' | 'id-back') => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (uploadType === 'receipt') setCapturedReceiptImage(result);
      else if (uploadType === 'id-front') setCapturedIdImageFront(result);
      else setCapturedIdImageBack(result);
    };
    reader.readAsDataURL(file);

    handleUpload(file, uploadType);
  };

  const handleUpload = async (file: File | string, uploadType: 'receipt' | 'id-front' | 'id-back') => {
      let setUploading: (isUploading: boolean) => void;
      let apiUrl: string;
      let fieldToSet: 'receiptUrl' | 'idImageUrlFront' | 'idImageUrlBack';
      let setImagePreview: (url: string | null) => void;

      switch(uploadType) {
        case 'receipt':
            setUploading = setIsUploadingReceipt;
            apiUrl = '/api/upload-receipt';
            fieldToSet = 'receiptUrl';
            setImagePreview = setCapturedReceiptImage;
            break;
        case 'id-front':
             setUploading = setIsUploadingIdFront;
             apiUrl = '/api/upload-id';
             fieldToSet = 'idImageUrlFront';
             setImagePreview = setCapturedIdImageFront;
             break;
        case 'id-back':
             setUploading = setIsUploadingIdBack;
             apiUrl = '/api/upload-id';
             fieldToSet = 'idImageUrlBack';
             setImagePreview = setCapturedIdImageBack;
             break;
      }
      
      setUploading(true);
      try {
          const formData = new FormData();
           if (typeof file === 'string') {
              const blob = await (await fetch(file)).blob();
              formData.append('file', blob, `captured-image.jpg`);
          } else {
              formData.append('file', file);
          }

          const response = await fetch(apiUrl, { method: 'POST', body: formData });
          if (!response.ok) throw new Error('Failed to upload.');
          const { publicUrl } = await response.json();
          
          form.setValue(fieldToSet, publicUrl);
          setImagePreview(publicUrl);

          // If it's an existing customer, update their profile directly
          if (existingCustomer && (uploadType === 'id-front' || uploadType === 'id-back')) {
              const customerRef = doc(firestore, 'customers', existingCustomer.id);
              await updateDoc(customerRef, { [fieldToSet]: publicUrl });
              // Update local state to reflect the change immediately
              setExistingCustomer(prev => prev ? { ...prev, [fieldToSet]: publicUrl } : null);
          }

          toast({ title: 'Success', description: `${uploadType} uploaded.` });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
          setImagePreview(null);
      } finally {
          setUploading(false);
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
            const newCustomerData: Partial<Customer> = {
                name: formattedCustomerName,
                accountNumber: accountNumber,
                address: values.address,
                phoneNumber: values.phoneNumber,
                idType: values.idType,
                idNumber: values.idNumber,
                tin: values.tin,
                sdNumbers: values.sdNumber ? [values.sdNumber] : [],
                createdAt: serverTimestamp(),
                idImageUrlFront: values.idImageUrlFront,
                idImageUrlBack: values.idImageUrlBack,
            };

            for (const key in newCustomerData) {
                if (newCustomerData[key as keyof Customer] === undefined) {
                    delete newCustomerData[key as keyof Customer];
                }
            }
            
            const docRef = await addDoc(collection(firestore, 'customers'), newCustomerData);
            customerId = docRef.id;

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
        } else if (existingCustomer && values.phoneNumber && values.phoneNumber !== existingCustomer.phoneNumber) {
             const customerRef = doc(firestore, 'customers', existingCustomer.id);
             await updateDoc(customerRef, { phoneNumber: values.phoneNumber });
             toast({ title: "Contact Number Updated", description: `Updated phone for ${existingCustomer.name}.` });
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

        const transactionData: Omit<Transaction, 'id'> & { id: string } = {
            id: transactionId,
            customerId: customerId,
            customerName: formattedCustomerName,
            address: existingCustomer?.address || values.address || '',
            idType: existingCustomer?.idType || values.idType || 'ID',
            idNumber: existingCustomer?.idNumber || values.idNumber || '',
            tin: existingCustomer?.tin || values.tin || '',
            phoneNumber: values.phoneNumber || '',
            sdNumber: values.sdNumber,
            date: values.date,
            district: values.district,
            amountDwt: values.amountDwt,
            priceDwt: values.priceDwt,
            total: values.total,
            er: values.er,
            usRate: values.usRate,
            g: values.g,
            r: values.r,
            t: values.t,
            createdAt: serverTimestamp(),
            receiptUrl: values.receiptUrl || '',
            isPrinted: false, // Always false on creation for the queue
        };
        
        const txRef = doc(firestore, 'transactions', transactionId);
        await setDoc(txRef, transactionData);

        // Add to print queue
        const queueRef = doc(firestore, 'queues', 'print_queue');
        await setDoc(queueRef, {
            transactionIds: arrayUnion(transactionId)
        }, { merge: true });
        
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
          description: `Transaction for ${formattedCustomerName} sent to print queue.`,
          action: (
             <Button asChild variant="secondary" size="sm">
                <Link href={`/transactions/${transactionId}/print`} target="_blank">
                    <Printer className="mr-2 h-4 w-4" />
                    Print Customer Receipt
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
  
  const isLoading = isUserLoading || areCustomersLoading;
  const isUploading = isUploadingReceipt || isUploadingIdFront || isUploadingIdBack;
  const isButtonDisabled = isSubmitting || areCustomersLoading || (!existingCustomer && !isNewCustomer && !customerNameInput) || isUploading;
  const uniqueSdNumbers = existingCustomer?.sdNumbers ? [...new Set(existingCustomer.sdNumbers)] : [];


  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Point of Sale</CardTitle>
          <CardDescription>
            Create a new transaction for a walk-in customer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6">
                
                {/* Customer and Date */}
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
                            <Input placeholder="e.g. 27.12.2025" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                </div>

                {/* District and SD Number */}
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
                                        <FormField
                                            control={form.control}
                                            name="phoneNumber"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Contact Number</FormLabel>
                                                    <FormControl><Input placeholder="e.g. 592-123-4567" {...field} /></FormControl>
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
                                                <FormControl><Textarea placeholder="123 Main St, Anytown, USA" {...field} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <FormField
                                                control={form.control}
                                                name="idType"
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>ID Type</FormLabel>
                                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                        <FormControl><SelectTrigger><SelectValue placeholder="Select ID type" /></SelectTrigger></FormControl>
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
                                                    <FormControl><Input placeholder="Enter ID number" {...field} /></FormControl>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <FormField
                                                control={form.control}
                                                name="tin"
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>TIN</FormLabel>
                                                    <FormControl><Input placeholder="Taxpayer ID Number" {...field} /></FormControl>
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
                                                    <FormControl><Input placeholder="Initial SD#" {...field} /></FormControl>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                    </>
                                  ) : (
                                    existingCustomer && !existingCustomer.phoneNumber && (
                                      <FormField
                                          control={form.control}
                                          name="phoneNumber"
                                          render={({ field }) => (
                                              <FormItem>
                                                  <FormLabel>Add Contact Number</FormLabel>
                                                  <FormControl><Input placeholder="e.g. 592-123-4567" {...field} /></FormControl>
                                                  <FormMessage />
                                              </FormItem>
                                          )}
                                      />
                                    )
                                  )}
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      {(isNewCustomer || (existingCustomer && !existingCustomer.idImageUrlFront)) && (
                                        <div>
                                            <FormLabel>Attach ID Image (Front)</FormLabel>
                                            {capturedIdImageFront && (
                                                <div className="relative w-40 aspect-[16/9] rounded-md overflow-hidden border mt-2">
                                                    <Image src={capturedIdImageFront} alt="ID front preview" fill className="object-cover" />
                                                </div>
                                            )}
                                            <div className="flex items-center gap-2 mt-2">
                                                <Input type="file" ref={idFrontFileInputRef} onChange={(e) => handleFileSelect(e, 'id-front')} className="hidden" accept="image/png, image/jpeg" />
                                                <Button type="button" variant="outline" size="sm" onClick={() => idFrontFileInputRef.current?.click()} disabled={isUploadingIdFront}>
                                                    {isUploadingIdFront ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}
                                                    {capturedIdImageFront ? 'Change' : 'Upload'}
                                                </Button>
                                                <IdCaptureDialog onImageCapture={(dataUrl) => handleUpload(dataUrl, 'id-front')} isUploading={isUploadingIdFront} />
                                            </div>
                                        </div>
                                      )}
                                      {(isNewCustomer || (existingCustomer && !existingCustomer.idImageUrlBack)) && (
                                        <div>
                                            <FormLabel>Attach ID Image (Back)</FormLabel>
                                            {capturedIdImageBack && (
                                                <div className="relative w-40 aspect-[16/9] rounded-md overflow-hidden border mt-2">
                                                    <Image src={capturedIdImageBack} alt="ID back preview" fill className="object-cover" />
                                                </div>
                                            )}
                                            <div className="flex items-center gap-2 mt-2">
                                                <Input type="file" ref={idBackFileInputRef} onChange={(e) => handleFileSelect(e, 'id-back')} className="hidden" accept="image/png, image/jpeg" />
                                                <Button type="button" variant="outline" size="sm" onClick={() => idBackFileInputRef.current?.click()} disabled={isUploadingIdBack}>
                                                    {isUploadingIdBack ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}
                                                    {capturedIdImageBack ? 'Change' : 'Upload'}
                                                </Button>
                                                <IdCaptureDialog onImageCapture={(dataUrl) => handleUpload(dataUrl, 'id-back')} isUploading={isUploadingIdBack} />
                                            </div>
                                        </div>
                                      )}
                                  </div>
                              </div>
                          </AccordionContent>
                      </AccordionItem>
                  </Accordion>
              )}
              

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                   <FormField
                    control={form.control}
                    name="amountDwt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Amount DWT</FormLabel>
                         <div className="flex gap-2">
                            <FormControl>
                              <Input type="number" placeholder="0.00" {...field} />
                            </FormControl>
                            <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('amountDwt', val)} />
                         </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                   <FormField
                    control={form.control}
                    name="priceDwt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Price DWT</FormLabel>
                         <div className="flex gap-2">
                            <FormControl>
                              <Input type="number" placeholder="0.00" {...field} />
                            </FormControl>
                            <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('priceDwt', val)} />
                         </div>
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
                        <div className="flex gap-2">
                            <FormControl>
                                <Input type="number" placeholder="0.00" {...field} />
                            </FormControl>
                            <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('usRate', val)} />
                         </div>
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
                        <div className="flex gap-2">
                            <FormControl>
                              <Input type="number" {...field} onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                            </FormControl>
                             <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('total', val)} />
                         </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
              </div>
              
              <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="item-1">
                      <AccordionTrigger>Tax Calculation</AccordionTrigger>
                      <AccordionContent>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 pt-4">
                              <FormField
                                  control={form.control}
                                  name="er"
                                  render={({ field }) => (
                                      <FormItem>
                                      <FormLabel>ER$</FormLabel>
                                      <div className="flex gap-2">
                                          <FormControl>
                                              <Input type="number" placeholder="0.00" {...field} />
                                          </FormControl>
                                          <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('er', val)} />
                                      </div>
                                      <FormMessage />
                                      </FormItem>
                                  )}
                                  />
                                  <FormField
                                  control={form.control}
                                  name="g"
                                  render={({ field }) => (
                                      <FormItem>
                                      <FormLabel>G$</FormLabel>
                                      <FormControl>
                                          <Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/>
                                      </FormControl>
                                      <FormMessage />
                                      </FormItem>
                                  )}
                                  />
                                  <FormField
                                  control={form.control}
                                  name="r"
                                  render={({ field }) => (
                                      <FormItem>
                                      <FormLabel>R$</FormLabel>
                                      <FormControl>
                                          <Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/>
                                      </FormControl>
                                      <FormMessage />
                                      </FormItem>
                                  )}
                                  />
                                  <FormField
                                  control={form.control}
                                  name="t"
                                  render={({ field }) => (
                                      <FormItem>
                                      <FormLabel>T$</FormLabel>
                                      <FormControl>
                                          <Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/>
                                      </FormControl>
                                      <FormMessage />
                                      </FormItem>
                                  )}
                                  />
                          </div>
                      </AccordionContent>
                  </AccordionItem>
              </Accordion>
              
              <div className="space-y-2">
                  <FormLabel>Attach Receipt</FormLabel>
                  <div className="flex items-center gap-4">
                      <Input
                          type="file"
                          ref={receiptFileInputRef}
                          onChange={(e) => handleFileSelect(e, 'receipt')}
                          className="hidden"
                          accept="image/png, image/jpeg"
                      />
                      <Button type="button" variant="outline" onClick={() => receiptFileInputRef.current?.click()} disabled={isUploadingReceipt}>
                          {isUploadingReceipt ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}
                          {capturedReceiptImage ? 'Change Receipt' : 'Attach Receipt'}
                      </Button>
                  
  
                  {capturedReceiptImage && (
                      <div className="flex items-center gap-2">
                      <Image src={capturedReceiptImage} alt="Receipt preview" width={80} height={45} className="rounded-md object-cover" />
                      <span className="text-sm text-muted-foreground">Receipt attached.</span>
                      </div>
                  )}
                  </div>
              </div>
  
              <div className="flex justify-end">
                  <Button type="submit" disabled={isButtonDisabled}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Add Transaction
                  </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
  
      <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="item-1">
              <AccordionTrigger className="text-lg font-medium">View All Transactions</AccordionTrigger>
              <AccordionContent className="pt-4">
                  <Card>
                      <CardHeader>
                        <CardTitle>All Transactions</CardTitle>
                        <CardDescription>A complete list of all transactions recorded in the system.</CardDescription>
                      </CardHeader>
                      <CardContent>
                          {areTransactionsLoading ? (
                              <div className="flex items-center justify-center p-8">
                                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                              </div>
                          ) : (
                              <DataTable
                                  columns={allTransactionColumns}
                                  data={transactions || []}
                                  filterColumn="customerName"
                                  filterPlaceholder="Filter by customer name..."
                              />
                          )}
                      </CardContent>
                  </Card>
              </AccordionContent>
          </AccordionItem>
      </Accordion>
    </div>
  );
}

