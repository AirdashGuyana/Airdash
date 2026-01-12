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
import { Camera, Loader2, Plus, PlusCircle, Printer } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, serverTimestamp, addDoc, updateDoc, doc, arrayUnion } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import Image from 'next/image';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { format } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DataTable } from '@/components/data-table';
import { allTransactionColumns } from './all-transaction-columns';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { logActivity } from '@/lib/activity-log';
import Link from 'next/link';

const transactionFormSchema = z.object({
  customerName: z.string().min(1, { message: 'Customer name is required.' }),
  date: z.string().min(1, { message: 'A date is required.'}),
  district: z.string().min(1, { message: 'District is required.' }),
  amountDwt: z.coerce.number().min(0, { message: 'Amount must be a positive number.' }),
  priceDwt: z.coerce.number().min(0, { message: 'Price must be a positive number.' }),
  total: z.coerce.number(),
  er: z.coerce.number().min(0, { message: 'ER$ must be a positive number.' }),
  g: z.coerce.number().min(0, { message: 'G$ must be a positive number.' }),
  r: z.coerce.number().min(0, { message: 'R$ must be a positive number.' }),
  t: z.coerce.number().min(0, { message: 'T$ must be a positive number.' }),
  receiptUrl: z.string().optional(),
  sdNumber: z.string().min(1, { message: 'An SD number is required.' }),
  address: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
  idImageUrl: z.string().optional(),
});


export default function TransactionsPage() {
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  
  const [isReceiptCameraOpen, setIsReceiptCameraOpen] = useState(false);
  const [isIdCameraOpen, setIsIdCameraOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
  const [capturedReceiptImage, setCapturedReceiptImage] = useState<string | null>(null);
  const [capturedIdImage, setCapturedIdImage] = useState<string | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);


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
      g: 0,
      r: 0,
      t: 0,
      address: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sdNumber: '',
      receiptUrl: '',
      idImageUrl: '',
    },
  });
  
  const totalValue = form.watch('total');

  const handleCustomerSearch = (name: string) => {
    if (name && customers) {
      const foundCustomer = customers.find(c => c.name.toLowerCase() === name.toLowerCase());
      if (foundCustomer) {
        setIsNewCustomer(false);
        setExistingCustomer(foundCustomer);
        form.setValue('customerName', foundCustomer.name);
        form.setValue('address', foundCustomer.address);
        form.setValue('idType', foundCustomer.idType);
        form.setValue('idNumber', foundCustomer.idNumber);
        form.setValue('tin', foundCustomer.tin);
        if (foundCustomer.sdNumbers && foundCustomer.sdNumbers.length > 0) {
          form.setValue('sdNumber', foundCustomer.sdNumbers[0]);
        } else {
          form.setValue('sdNumber', '');
        }
        if (foundCustomer.idImageUrl) {
          form.setValue('idImageUrl', foundCustomer.idImageUrl);
          setCapturedIdImage(foundCustomer.idImageUrl);
        } else {
          form.setValue('idImageUrl', '');
          setCapturedIdImage(null);
        }
      } else {
        setIsNewCustomer(true);
        setExistingCustomer(null);
        form.setValue('customerName', name);
        form.setValue('address', '');
        form.setValue('idType', 'ID');
        form.setValue('idNumber', '');
        form.setValue('tin', '');
        form.setValue('sdNumber', '');
        form.setValue('idImageUrl', '');
        setCapturedIdImage(null);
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
  
  const isCameraOpen = isReceiptCameraOpen || isIdCameraOpen;

  useEffect(() => {
    if (isCameraOpen) {
      const getCameraPermission = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setHasCameraPermission(false);
          toast({ variant: 'destructive', title: 'Error', description: 'Camera not supported on this device.' });
          return;
        }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
          setHasCameraPermission(true);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        } catch (error) {
          setHasCameraPermission(false);
          toast({
            variant: 'destructive',
            title: 'Camera Access Denied',
            description: 'Please enable camera permissions in your browser settings.',
          });
        }
      };
      getCameraPermission();
    } else {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
        videoRef.current.srcObject = null;
      }
    }
  }, [isCameraOpen, toast]);

    const handleCapture = (uploadType: 'receipt' | 'id') => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const context = canvas.getContext('2d');
            if (context) {
                context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
                canvas.toBlob(async (blob) => {
                    if (!blob) {
                        toast({ variant: 'destructive', title: 'Error', description: 'Failed to capture image.' });
                        return;
                    }
                    setIsSubmitting(true);
                    
                    const apiUrl = uploadType === 'receipt' ? '/api/upload-receipt' : '/api/upload-id';
                    
                    try {
                        const formData = new FormData();
                        formData.append('file', blob, 'upload.jpg');

                        const response = await fetch(apiUrl, {
                            method: 'POST',
                            body: formData,
                        });

                        if (!response.ok) {
                            const errorData = await response.json();
                            throw new Error(errorData.error || 'Failed to upload file.');
                        }

                        const { publicUrl } = await response.json();
                        
                        if (uploadType === 'receipt') {
                            setCapturedReceiptImage(publicUrl);
                            form.setValue('receiptUrl', publicUrl);
                            toast({ title: 'Success', description: 'Receipt uploaded successfully.' });
                        } else {
                             setCapturedIdImage(publicUrl);
                             form.setValue('idImageUrl', publicUrl);
                             toast({ title: 'Success', description: 'ID image uploaded successfully.' });
                        }

                    } catch (error) {
                        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
                    } finally {
                        setIsSubmitting(false);
                        if (uploadType === 'receipt') {
                          setIsReceiptCameraOpen(false);
                        } else {
                          setIsIdCameraOpen(false);
                        }
                    }
                }, 'image/jpeg', 0.9);
            }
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
  
  const capitalizeWords = (str: string) => {
    if (!str) return '';
    return str.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
  };


  async function onSubmit(values: z.infer<typeof transactionFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    let customerId = existingCustomer?.id;
    const formattedName = capitalizeWords(values.customerName);

    try {
        if (isNewCustomer) {
            const newCustomerData: { [key: string]: any } = {
                name: formattedName,
                address: values.address,
                idType: values.idType,
                idNumber: values.idNumber,
                tin: values.tin,
                sdNumbers: values.sdNumber ? [values.sdNumber] : [],
                createdAt: serverTimestamp(),
                idImageUrl: values.idImageUrl,
            };

            for (const key in newCustomerData) {
                if (newCustomerData[key] === undefined) {
                    newCustomerData[key] = '';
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
              details: `Created new customer via transaction form: ${formattedName}`
            });

            toast({
                title: 'Customer Added',
                description: `Successfully added new customer ${formattedName}.`,
            });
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

        const transactionData: { [key: string]: any } = {
            customerId: customerId,
            customerName: formattedName,
            address: existingCustomer?.address || values.address || '',
            idType: existingCustomer?.idType || values.idType || 'ID',
            idNumber: existingCustomer?.idNumber || values.idNumber || '',
            tin: existingCustomer?.tin || values.tin || '',
            sdNumber: values.sdNumber,
            date: values.date,
            district: values.district,
            amountDwt: values.amountDwt,
            priceDwt: values.priceDwt,
            total: values.total,
            er: values.er,
            g: values.g,
            r: values.r,
            t: values.t,
            createdAt: serverTimestamp(),
            receiptUrl: values.receiptUrl,
        };
        
        for (const key in transactionData) {
            if (transactionData[key] === undefined) {
                transactionData[key] = '';
            }
        }

        const transactionDocRef = await addDoc(collection(firestore, 'transactions'), transactionData);
        
        logActivity({
          firestore,
          user,
          action: 'create',
          entityType: 'Transaction',
          entityId: transactionDocRef.id,
          details: `Created transaction for ${formattedName} totaling $${values.total}`
        });

        toast({
          title: 'Transaction Added',
          description: `Successfully added transaction for ${formattedName}.`,
          action: (
             <Button asChild variant="secondary" size="sm">
                <Link href={`/transactions/${transactionDocRef.id}/print`}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Receipt
                </Link>
            </Button>
          )
        });
        form.reset();
        setCustomerNameInput('');
        setCapturedReceiptImage(null);
        setCapturedIdImage(null);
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
  const customerNameValue = form.getValues('customerName');

  if (isLoading) {
     return (
       <div className="space-y-8">
         <Card>
           <CardHeader>
             <Skeleton className="h-8 w-48" />
             <Skeleton className="h-4 w-64" />
           </CardHeader>
           <CardContent>
             <div className="space-y-6">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <Skeleton className="h-10 w-32" />
             </div>
           </CardContent>
         </Card>
       </div>
     );
  }

  const isButtonDisabled = isSubmitting || areCustomersLoading || (!existingCustomer && !isNewCustomer && !customerNameValue);
  const uniqueSdNumbers = existingCustomer?.sdNumbers ? [...new Set(existingCustomer.sdNumbers)] : [];


  return (
    <div className="space-y-8">
    <Card>
      <CardHeader>
        <CardTitle>Add New Transaction</CardTitle>
        <CardDescription>
          Create a new transaction. Enter a name to find an existing customer or create a new one.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
             
             {isNewCustomer && customerNameInput && (
                 <Accordion type="single" collapsible defaultValue="item-1" className="w-full">
                    <AccordionItem value="item-1">
                        <AccordionTrigger>
                            <p className="text-sm font-medium text-foreground">New Customer Details</p>
                        </AccordionTrigger>
                        <AccordionContent>
                            <div className="space-y-4 pt-4">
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
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                                    <div className="flex items-center gap-4">
                                        <Dialog open={isIdCameraOpen} onOpenChange={setIsIdCameraOpen}>
                                            <DialogTrigger asChild>
                                            <Button type="button" variant="outline" size="sm">
                                                <Camera className="mr-2 h-4 w-4" />
                                                {capturedIdImage ? 'Retake ID' : 'Attach ID'}
                                            </Button>
                                            </DialogTrigger>
                                            <DialogContent className="max-w-md w-full">
                                            <DialogHeader><DialogTitle>Capture ID Image</DialogTitle></DialogHeader>
                                            <div>
                                                <video ref={videoRef} className="w-full aspect-[3/4] rounded-md bg-muted" autoPlay muted playsInline />
                                                <canvas ref={canvasRef} className="hidden" />
                                                {hasCameraPermission === false && (
                                                <Alert variant="destructive" className="mt-4">
                                                    <AlertTitle>Camera Access Denied</AlertTitle>
                                                    <AlertDescription>Please enable camera permissions.</AlertDescription>
                                                </Alert>
                                                )}
                                            </div>
                                            <DialogFooter>
                                                <Button onClick={() => handleCapture('id')} disabled={!hasCameraPermission || isSubmitting}>
                                                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                                                Capture & Upload
                                                </Button>
                                            </DialogFooter>
                                            </DialogContent>
                                        </Dialog>
                                        {capturedIdImage && (
                                            <div className="flex items-center gap-2">
                                            <Image src={capturedIdImage} alt="ID preview" width={40} height={40} className="rounded-md object-cover aspect-[3/4]" />
                                            <span className="text-sm text-muted-foreground">ID attached.</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
             )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 <FormField
                  control={form.control}
                  name="amountDwt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount DWT</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="0.00" {...field} />
                      </FormControl>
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
                      <FormControl>
                        <Input type="number" placeholder="0.00" {...field} />
                      </FormControl>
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
                      <FormControl>
                        <Input type="number" {...field} onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                      </FormControl>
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
                                    <FormControl>
                                        <Input type="number" placeholder="0.00" {...field} />
                                    </FormControl>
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
                <Dialog open={isReceiptCameraOpen} onOpenChange={setIsReceiptCameraOpen}>
                    <DialogTrigger asChild>
                    <Button type="button" variant="outline">
                        <Camera className="mr-2 h-4 w-4" />
                        {capturedReceiptImage ? 'Retake Receipt' : 'Attach Receipt'}
                    </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-xl w-full">
                    <DialogHeader>
                        <DialogTitle>Capture Receipt</DialogTitle>
                    </DialogHeader>
                    <div>
                        <video ref={videoRef} className="w-full aspect-[16/9] rounded-md bg-muted" autoPlay muted playsInline />
                        <canvas ref={canvasRef} className="hidden" />
                        {hasCameraPermission === false && (
                            <Alert variant="destructive" className="mt-4">
                                <AlertTitle>Camera Access Denied</AlertTitle>
                                <AlertDescription>
                                    Please enable camera permissions in your browser settings to use this feature.
                                </AlertDescription>
                            </Alert>
                        )}
                    </div>
                    <DialogFooter>
                        <Button onClick={() => handleCapture('receipt')} disabled={!hasCameraPermission || isSubmitting}>
                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                        Capture & Upload
                        </Button>
                    </DialogFooter>
                    </DialogContent>
                </Dialog>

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
    </div>
  );
}
