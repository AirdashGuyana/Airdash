'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { doc, collection, query, where, updateDoc, arrayUnion, arrayRemove, Timestamp } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CustomerDocument, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, FilePenLine, ArrowLeft, Printer, Download, FileText, Trash2, Upload, Eye, KeyRound } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import Image from 'next/image';
import { getTransactionColumns } from './transaction-columns';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { toTitleCase } from '@/lib/utils';
import { CustomerAvatar } from '@/components/customers/customer-avatar';

const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : (names.length === 1 ? names[0].charAt(1).toUpperCase() : '');
    const uniqueId = Math.random().toString().slice(2, 8);
    return `${firstInitial}${lastInitial}-${uniqueId}`;
};

// New component for the document viewer
function DocumentViewer({ document }: { document: CustomerDocument }) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button size="icon" variant="ghost">
                    <Eye className="h-4 w-4" />
                    <span className="sr-only">View {document.name}</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl w-full h-[90vh]">
                <DialogHeader>
                    <DialogTitle>{document.name}</DialogTitle>
                </DialogHeader>
                <div className="h-full w-full border rounded-md">
                    <iframe
                        src={document.url}
                        title={document.name}
                        className="w-full h-full"
                        frameBorder="0"
                    />
                </div>
                 <div className="flex justify-end">
                    <Button asChild variant="outline">
                        <a href={document.url} target="_blank" rel="noopener noreferrer" download>
                            <Download className="mr-2 h-4 w-4" />
                            Download
                        </a>
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function PortalAccessCard({ customer, customerRef }: { customer: Customer, customerRef: any}) {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [generatedPin, setGeneratedPin] = useState<string | null>(null);

    const handleTogglePortalAccess = async (isEnabled: boolean) => {
        if (!customerRef || !user) return;
        setIsSubmitting(true);
        try {
            await updateDoc(customerRef, { isPortalEnabled: isEnabled });

            logActivity({
              firestore,
              user,
              action: 'update',
              entityType: 'Customer',
              entityId: customer.id,
              details: `Customer portal ${isEnabled ? 'enabled' : 'disabled'} for ${customer.name}`
            });

            toast({ title: 'Portal Access Updated', description: `Customer portal has been ${isEnabled ? 'enabled' : 'disabled'}.` });
        } catch(e) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not update portal access.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGeneratePin = async () => {
        if (!customerRef || !user) return;
        setIsSubmitting(true);
        const newPin = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit PIN
        try {
            await updateDoc(customerRef, { 
                portalPin: newPin,
                portalPinHasBeenChanged: false,
                isPortalEnabled: true // Also enable portal if generating a pin
            });

            logActivity({
              firestore,
              user,
              action: 'update',
              entityType: 'Customer',
              entityId: customer.id,
              details: `Generated new temporary PIN for ${customer.name}`
            });

            setGeneratedPin(newPin); // Show PIN in dialog
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not generate PIN.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>Customer Portal Access</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border p-3 shadow-sm">
                        <div className="space-y-0.5">
                            <p className="text-sm font-medium">Portal Enabled</p>
                            <p className="text-xs text-muted-foreground">
                                {customer.isPortalEnabled ? 'Customer can log in to the portal.' : 'Customer cannot log in.'}
                            </p>
                        </div>
                        <Switch
                            checked={customer.isPortalEnabled}
                            onCheckedChange={handleTogglePortalAccess}
                            disabled={isSubmitting}
                        />
                    </div>
                     <Button onClick={handleGeneratePin} disabled={isSubmitting} className="w-full">
                        {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <KeyRound className="mr-2 h-4 w-4" />}
                        {customer.portalPin ? 'Reset Temporary PIN' : 'Generate Temporary PIN'}
                    </Button>
                </CardContent>
            </Card>
            <AlertDialog open={!!generatedPin} onOpenChange={(open) => !open && setGeneratedPin(null)}>
                 <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Temporary PIN Generated</AlertDialogTitle>
                        <p>Please provide this temporary PIN to the customer. They will be required to change it on their first login.</p>
                    </AlertDialogHeader>
                    <div className="my-8 text-center">
                        <p className="text-4xl font-bold tracking-widest bg-muted p-4 rounded-md">{generatedPin}</p>
                    </div>
                    <AlertDialogFooter>
                        <Button onClick={() => setGeneratedPin(null)}>Close</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}


export default function CustomerDetailsPage() {
  const { customerId } = useParams();
  const firestore = useFirestore();
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const docFileInputRef = useRef<HTMLInputElement>(null);

  const customerRef = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return doc(firestore, 'customers', customerId as string);
  }, [firestore, customerId]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return query(collection(firestore, 'transactions'), where('customerId', '==', customerId));
  }, [firestore, customerId]);
  
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);

  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  useEffect(() => {
    // Backfill accountNumber for existing customers
    if (customer && !customer.accountNumber && customerRef) {
      const newAccountNumber = generateAccountNumber(customer.name);
      updateDoc(customerRef, { accountNumber: newAccountNumber })
        .catch(err => console.error("Failed to backfill account number:", err));
    }
  }, [customer, customerRef]);
  
  const handleDocumentSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    handleDocumentUpload(file);
  };

  const handleDocumentUpload = async (file: File) => {
    if (!customerRef) return;
    setIsUploadingDoc(true);

    try {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/upload-document', { method: 'POST', body: formData });
        if (!response.ok) throw new Error('Failed to upload document.');
        
        const { publicUrl, originalName } = await response.json();
        
        const newDocument: Omit<CustomerDocument, 'id'> & { id: string } = {
            id: uuidv4(),
            name: originalName,
            url: publicUrl,
            createdAt: new Date(),
        };

        await updateDoc(customerRef, {
            documents: arrayUnion(newDocument)
        });

        logActivity({
            firestore,
            user,
            action: 'update',
            entityType: 'Customer',
            entityId: customerId as string,
            details: `Uploaded document "${originalName}" to ${customer?.name}`
        });

        toast({ title: 'Success', description: `Document "${originalName}" uploaded.` });
    } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
    } finally {
        setIsUploadingDoc(false);
    }
  };

  const handleRemoveDocument = (docToRemove: CustomerDocument) => {
    if (!customerRef) return;
    setIsSubmitting(true);

    updateDocumentNonBlocking(customerRef, {
        documents: arrayRemove(docToRemove)
    });

    logActivity({
      firestore,
      user,
      action: 'update',
      entityType: 'Customer',
      entityId: customerId as string,
      details: `Removed document "${docToRemove.name}" from ${customer?.name}`
    });

    toast({ title: 'Document Removed', description: `Successfully removed ${docToRemove.name}.` });
    setIsSubmitting(false);
  };

  const formatDocumentDate = (createdAt: any) => {
    if (!createdAt) return '...';
    if (createdAt instanceof Timestamp) {
      return format(createdAt.toDate(), 'd MMM yyyy, h:mm a');
    }
    if (createdAt instanceof Date) {
      return format(createdAt, 'd MMM yyyy, h:mm a');
    }
    try {
      // Fallback for string or other formats
      const date = new Date(createdAt);
      if (!isNaN(date.getTime())) {
        return format(date, 'd MMM yyyy, h:mm a');
      }
    } catch (e) {
      // Ignore
    }
    return '...';
  };

  const transactionColumns = useMemo(() => {
    if (!customer || !companyProfile) return [];
    return getTransactionColumns(customer, companyProfile);
  }, [customer, companyProfile]);

  if (isCustomerLoading || isProfileLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10" />
            <Skeleton className="h-8 w-48" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
          <div className="xl:col-span-3 space-y-6">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
          <div className="xl:col-span-2 space-y-6">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!customer) {
    return (
       <Card>
        <CardHeader>
          <CardTitle>Customer Not Found</CardTitle>
        </CardHeader>
        <CardContent>
          <p>The customer you are looking for does not exist.</p>
           <Button onClick={() => router.back()} variant="outline" className="mt-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go Back
          </Button>
        </CardContent>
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
                <CustomerAvatar customer={customer} size={64} className="shrink-0" />
                 <div className="min-w-0">
                    <h1 className="text-2xl font-semibold md:text-3xl break-words">{toTitleCase(customer.name)}</h1>
                    <p className="text-muted-foreground text-sm">Customer since {customer.createdAt ? format(new Date(customer.createdAt.seconds * 1000), 'd MMM yyyy, h:mm a') : 'N/A'}</p>
                 </div>
            </div>
            <div className="flex w-full md:w-auto items-center gap-2">
                <Button onClick={() => router.push(`/customers/${customerId}/print`)} variant="outline">
                    <Printer className="mr-2 h-4 w-4" />
                    Print Profile
                </Button>
                <Button onClick={() => router.push(`/customers/${customerId}/edit`)}>
                    <FilePenLine className="mr-2 h-4 w-4" />
                    Edit Customer
                </Button>
            </div>
        </div>
      
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
         <div className="xl:col-span-3 space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Customer Information</CardTitle>
                    <CardDescription>Personal and identification details.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                     <div className="grid gap-4 text-sm sm:grid-cols-2">
                        <div className="grid gap-1.5">
                           <p className="text-muted-foreground">Account Number</p>
                           <p className="font-medium">{customer.accountNumber}</p>
                        </div>
                        <div className="grid gap-1.5">
                           <p className="text-muted-foreground">Contact Number</p>
                           <p className="font-medium">{customer.phoneNumber || 'N/A'}</p>
                        </div>
                         <div className="grid gap-1.5 sm:col-span-2">
                           <p className="text-muted-foreground">Address</p>
                           <p className="font-medium">{customer.address}, Guyana</p>
                        </div>
                     </div>
                    <Separator />
                     <div className="grid gap-4 text-sm sm:grid-cols-2">
                        <div className="grid gap-1.5">
                           <p className="text-muted-foreground">ID Type</p>
                           <p className="font-medium">{customer.idType}</p>
                        </div>
                        <div className="grid gap-1.5">
                           <p className="text-muted-foreground">ID Number</p>
                           <p className="font-medium">{customer.idNumber}</p>
                        </div>
                         <div className="grid gap-1.5 sm:col-span-2">
                           <p className="text-muted-foreground">TIN</p>
                           <p className="font-medium">{customer.tin}</p>
                        </div>
                         <div className="grid gap-1.5 sm:col-span-2">
                           <p className="text-muted-foreground">Location (Source of Gold)</p>
                           <p className="font-medium">{customer.location || 'N/A'}</p>
                        </div>
                     </div>
                    <Separator />
                    <div className="grid gap-2 text-sm">
                        <p className="text-muted-foreground">SD Numbers</p>
                        <div className="flex flex-wrap gap-2">
                            {customer.sdNumbers?.map(sd => (
                                <Badge key={sd} variant="secondary">{sd}</Badge>
                            ))}
                             {(!customer.sdNumbers || customer.sdNumbers.length === 0) && (
                                <p className="text-sm text-muted-foreground">No SD numbers assigned.</p>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>
             <Card>
                <CardHeader>
                <CardTitle>Transaction History</CardTitle>
                <CardDescription>A list of all transactions for {toTitleCase(customer.name)}.</CardDescription>
                </CardHeader>
                <CardContent>
                {areTransactionsLoading ? (
                    <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                ) : (
                    <DataTable
                    columns={transactionColumns}
                    data={transactions || []}
                    filterColumn="date"
                    filterPlaceholder="Filter by date..."
                    meta={{ customer, companyProfile }}
                    />
                )}
                </CardContent>
            </Card>
         </div>

        <div className="xl:col-span-2 space-y-6">
            <PortalAccessCard customer={customer} customerRef={customerRef} />
            <Card>
                <CardHeader><CardTitle>ID Images</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
                     <div className="space-y-2">
                        <p className="text-sm font-medium">Front</p>
                        {customer.idImageUrlFront ? (
                            <Dialog>
                                <DialogTrigger asChild>
                                <div className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-lg border shadow-sm">
                                    <Image src={customer.idImageUrlFront} alt="Customer ID Front" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
                                </div>
                                </DialogTrigger>
                                <DialogContent className="max-w-2xl w-full">
                                    <DialogHeader>
                                        <DialogTitle>Customer ID (Front): {customer.idNumber}</DialogTitle>
                                    </DialogHeader>
                                    <div className="relative mx-auto w-full max-w-xl aspect-[16/9] overflow-hidden rounded-md">
                                    <Image src={customer.idImageUrlFront} alt="Customer ID Front" fill sizes="(max-width: 1200px) 100vw, 80vw" className="object-contain" />
                                    </div>
                                </DialogContent>
                            </Dialog>
                        ) : (
                            <div className="aspect-[16/9] w-full flex items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                <span>No Image</span>
                            </div>
                        )}
                     </div>
                     <div className="space-y-2">
                        <p className="text-sm font-medium">Back</p>
                         {customer.idImageUrlBack ? (
                            <Dialog>
                                <DialogTrigger asChild>
                                <div className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-lg border shadow-sm">
                                    <Image src={customer.idImageUrlBack} alt="Customer ID Back" fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
                                </div>
                                </DialogTrigger>
                                <DialogContent className="max-w-2xl w-full">
                                    <DialogHeader>
                                        <DialogTitle>Customer ID (Back): {customer.idNumber}</DialogTitle>
                                    </DialogHeader>
                                    <div className="relative mx-auto w-full max-w-xl aspect-[16/9] overflow-hidden rounded-md">
                                    <Image src={customer.idImageUrlBack} alt="Customer ID Back" fill sizes="(max-width: 1200px) 100vw, 80vw" className="object-contain" />
                                    </div>
                                </DialogContent>
                            </Dialog>
                        ) : (
                            <div className="aspect-[16/9] w-full flex items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                <span>No Image</span>
                            </div>
                        )}
                     </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Documents</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <Input 
                        type="file" 
                        ref={docFileInputRef} 
                        onChange={handleDocumentSelect} 
                        className="hidden" 
                    />
                    <Button type="button" variant="outline" className="w-full" onClick={() => docFileInputRef.current?.click()} disabled={isUploadingDoc}>
                        {isUploadingDoc ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                        Upload New Document
                    </Button>
                    <Separator />
                    <div className="space-y-2">
                         {customer.documents && customer.documents.length > 0 ? (
                            customer.documents.map(doc => (
                                <div key={doc.id} className="flex items-center justify-between p-2 rounded-md border text-sm">
                                    <div className="flex items-center gap-2 truncate">
                                        <FileText className="h-4 w-4 shrink-0" />
                                        <div className="flex flex-col truncate">
                                            <span className="truncate font-medium">{doc.name}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {formatDocumentDate(doc.createdAt)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <DocumentViewer document={doc} />
                                        <Button type="button" variant="ghost" size="icon" onClick={() => handleRemoveDocument(doc)} disabled={isSubmitting}>
                                            <Trash2 className="h-4 w-4 text-destructive" />
                                            <span className="sr-only">Remove {doc.name}</span>
                                        </Button>
                                    </div>
                                </div>
                            ))
                         ) : (
                             <p className="text-sm text-muted-foreground text-center py-4">No documents uploaded.</p>
                         )}
                    </div>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}