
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
import { Camera, Loader2, Paperclip } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, serverTimestamp, addDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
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

const transactionFormSchema = z.object({
  customerName: z.string().min(2, { message: 'Customer name must be at least 2 characters.' }),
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
  // New customer fields
  address: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
  sdNumber: z.string().optional(),
  idImageUrl: z.string().optional(),
}).refine(data => {
    // If the customer is new, these fields are required
    if (data.customerName && !data.address) return false;
    if (data.customerName && !data.idType) return false;
    if (data.customerName && !data.idNumber) return false;
    if (data.customerName && !data.tin) return false;
    if (data.customerName && !data.sdNumber) return false;
    return true;
}, {
    message: "Please fill out all fields for the new customer.",
    path: ["address"], // show error on one of the new fields
});


export default function TransactionsPage() {
  const { isUserLoading } = useUser();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  
  const [isReceiptCameraOpen, setIsReceiptCameraOpen] = useState(false);
  const [isIdCameraOpen, setIsIdCameraOpen] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | undefined>(undefined);
  const [capturedReceiptImage, setCapturedReceiptImage] = useState<string | null>(null);
  const [capturedIdImage, setCapturedIdImage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);


  const customersQuery = useMemoFirebase(() => {
    if (!firestore || isUserLoading) return null;
    return collection(firestore, 'customers');
  }, [firestore, isUserLoading]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const form = useForm<z.infer<typeof transactionFormSchema>>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      customerName: '',
      date: new Date().toLocaleDateString('en-CA'),
      district: '2',
      amountDwt: 0,
      priceDwt: 0,
      total: 0,
      er: 210,
      g: 0,
      r: 0,
      t: 0,
    },
  });
  
  const customerNameValue = form.watch('customerName');
  const totalValue = form.watch('total');

  useEffect(() => {
    if (customerNameValue && customers) {
      const foundCustomer = customers.find(c => c.name.toLowerCase() === customerNameValue.toLowerCase());
      if (foundCustomer) {
        setIsNewCustomer(false);
        setExistingCustomer(foundCustomer);
        form.setValue('address', foundCustomer.address);
        form.setValue('idType', foundCustomer.idType);
        form.setValue('idNumber', foundCustomer.idNumber);
        form.setValue('tin', foundCustomer.tin);
        form.setValue('sdNumber', foundCustomer.sdNumber);
        form.setValue('idImageUrl', foundCustomer.idImageUrl);
      } else {
        setIsNewCustomer(true);
        setExistingCustomer(null);
        form.setValue('address', '');
        form.setValue('idType', 'ID');
        form.setValue('idNumber', '');
        form.setValue('tin', '');
        form.setValue('sdNumber', '');
        form.setValue('idImageUrl', undefined);
      }
    }
  }, [customerNameValue, customers, form]);


  useEffect(() => {
    const total = typeof totalValue === 'number' && !isNaN(totalValue) ? totalValue : 0;
    if (total > 0) {
      const g = total + (total * 0.075);
      const t = (g - total) / 3;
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
          console.error('Camera API is not available.');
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
          console.error('Error accessing camera:', error);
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
                    const fileName = uploadType === 'receipt' ? 'receipt.jpg' : 'id.jpg';

                    try {
                        const formData = new FormData();
                        formData.append('file', blob, fileName);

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
                        console.error('Upload failed:', error);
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


  async function onSubmit(values: z.infer<typeof transactionFormSchema>) {
    if (!firestore) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Firestore is unavailable.',
      });
      return;
    }
    setIsSubmitting(true);
    
    let customerId = existingCustomer?.id;
    let customerDataForTx = {
        name: values.customerName,
        address: existingCustomer?.address || values.address!,
        idType: existingCustomer?.idType || values.idType!,
        idNumber: existingCustomer?.idNumber || values.idNumber!,
        tin: existingCustomer?.tin || values.tin!,
        sdNumber: existingCustomer?.sdNumber || values.sdNumber!,
    };


    if (isNewCustomer) {
        if (!values.address || !values.idType || !values.idNumber || !values.tin || !values.sdNumber) {
             toast({
                variant: 'destructive',
                title: 'Missing Information',
                description: 'Please fill all details for the new customer.',
            });
            setIsSubmitting(false);
            return;
        }
        const newCustomerData = {
            name: values.customerName,
            address: values.address,
            idType: values.idType,
            idNumber: values.idNumber,
            tin: values.tin,
            sdNumber: values.sdNumber,
            idImageUrl: values.idImageUrl,
            createdAt: serverTimestamp(),
        };
        try {
            const docRef = await addDoc(collection(firestore, 'customers'), newCustomerData);
            customerId = docRef.id;
            toast({
                title: 'Customer Added',
                description: `Successfully added new customer ${values.customerName}.`,
            });
        } catch (error) {
            console.error("Error creating customer:", error);
            toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Could not create new customer.',
            });
            setIsSubmitting(false);
            return;
        }
    }
    
    if (!customerId) {
         toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not determine customer.',
        });
        setIsSubmitting(false);
        return;
    }

    const transactionData: Omit<Transaction, 'id' | 'date'> & { date: string } = {
      ...values,
      customerId: customerId,
      customerName: customerDataForTx.name,
      address: customerDataForTx.address,
      idType: customerDataForTx.idType,
      idNumber: customerDataForTx.idNumber,
      tin: customerDataForTx.tin,
      sdNumber: customerDataForTx.sdNumber,
      createdAt: serverTimestamp(),
    };

    addDocumentNonBlocking(collection(firestore, 'transactions'), transactionData);

    toast({
      title: 'Transaction Added',
      description: `Successfully added transaction for ${values.customerName}.`,
    });
    form.reset({
        customerName: '',
        date: new Date().toLocaleDateString('en-CA'),
        district: '2',
        amountDwt: 0,
        priceDwt: 0,
        total: 0,
        er: 210,
        g: 0,
        r: 0,
        t: 0,
    });
    setCapturedReceiptImage(null);
    setCapturedIdImage(null);
    setIsNewCustomer(false);
    setExistingCustomer(null);
    setIsSubmitting(false);
  }
  

  if (isUserLoading) {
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
                <div className="grid grid-cols-2 gap-6">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <div className="grid grid-cols-4 gap-6">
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add New Transaction</CardTitle>
        <CardDescription>
          Create a new transaction record. Enter a name to find an existing customer or create a new one.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="customerName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Customer Name</FormLabel>
                    <FormControl>
                        <Input placeholder="Enter customer name..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl>
                      <Input placeholder="YYYY-MM-DD" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
             
             {isNewCustomer && customerNameValue && (
                <div className="space-y-4 p-4 border rounded-md bg-muted/50">
                     <p className="text-sm font-medium text-foreground">New Customer Details</p>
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
                                    <Input placeholder="SD#" {...field} />
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                     <div className="flex items-center gap-4">
                        <Dialog open={isIdCameraOpen} onOpenChange={setIsIdCameraOpen}>
                            <DialogTrigger asChild>
                            <Button type="button" variant="outline" size="sm">
                                <Paperclip className="mr-2 h-4 w-4" />
                                Attach ID
                            </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-sm">
                            <DialogHeader><DialogTitle>Capture ID Image</DialogTitle></DialogHeader>
                            <div>
                                <video ref={videoRef} className="w-full aspect-[9/16] rounded-md bg-muted" autoPlay muted playsInline />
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
                            <Image src={capturedIdImage} alt="ID preview" width={40} height={40} className="rounded-md object-cover" />
                            <span className="text-sm text-muted-foreground">ID attached.</span>
                            </div>
                        )}
                    </div>
                </div>
             )}
             
            {existingCustomer && (
              <div className="space-y-4 p-4 border rounded-md bg-muted/50">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <p><strong className="font-medium">Address:</strong> {existingCustomer.address}</p>
                      <div>
                        <p><strong className="font-medium">ID Type:</strong> {existingCustomer.idType}</p>
                        <p><strong className="font-medium">ID Number:</strong> {existingCustomer.idNumber}</p>
                      </div>
                      <p><strong className="font-medium">TIN:</strong> {existingCustomer.tin}</p>
                      <p><strong className="font-medium">SD#:</strong> {existingCustomer.sdNumber}</p>
                  </div>
              </div>
             )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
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
            
            <div className="flex items-center gap-4">
              <Dialog open={isReceiptCameraOpen} onOpenChange={setIsReceiptCameraOpen}>
                <DialogTrigger asChild>
                  <Button type="button" variant="outline">
                    <Paperclip className="mr-2 h-4 w-4" />
                    Attach Receipt
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-xl">
                  <DialogHeader>
                    <DialogTitle>Capture Receipt</DialogTitle>
                  </DialogHeader>
                  <div>
                    <video ref={videoRef} className="w-full aspect-[9/16] rounded-md bg-muted" autoPlay muted playsInline />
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
                  <Image src={capturedReceiptImage} alt="Receipt preview" width={40} height={40} className="rounded-md object-cover" />
                  <span className="text-sm text-muted-foreground">Receipt attached.</span>
                </div>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting || (!existingCustomer && !isNewCustomer)}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add Transaction
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

    

    