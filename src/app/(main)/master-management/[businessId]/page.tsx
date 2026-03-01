'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc, useCollection } from '@/firebase';
import { doc, collection, query, where, orderBy } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Business, Invoice } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, FilePenLine } from 'lucide-react';
import { format } from 'date-fns';
import { useMemo } from 'react';
import { getInvoiceColumns } from './invoice-columns';
import { DataTable } from '@/components/data-table';
import { AddInvoiceDialog } from '@/components/master-management/add-invoice-dialog';

export default function BusinessDetailsPage() {
  const { businessId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();

  const businessRef = useMemoFirebase(() => {
    if (!firestore || !businessId) return null;
    return doc(firestore, 'businesses', businessId as string);
  }, [firestore, businessId]);

  const { data: business, isLoading: isBusinessLoading } = useDoc<Business>(businessRef);

  const invoicesQuery = useMemoFirebase(() => {
    if (!firestore || !businessId) return null;
    return query(collection(firestore, `businesses/${businessId}/invoices`), orderBy('date', 'desc'));
  }, [firestore, businessId]);

  const { data: invoices, isLoading: areInvoicesLoading } = useCollection<Invoice>(invoicesQuery);

  const invoiceColumns = useMemo(() => getInvoiceColumns(), []);

  const isLoading = isBusinessLoading || areInvoicesLoading;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="grid grid-cols-1 gap-6">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Business Not Found</CardTitle>
        </CardHeader>
        <CardContent>
          <p>The business you are looking for does not exist.</p>
          <Button onClick={() => router.back()} variant="outline" className="mt-4">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go Back
          </Button>
        </CardContent>
      </Card>
    );
  }
  
  const purchaseDate = business.purchaseDate?.toDate();

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button onClick={() => router.back()} variant="outline" size="icon" className="h-9 w-9 shrink-0">
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back</span>
          </Button>
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">{business.name}</h1>
            <p className="text-muted-foreground text-sm">Client since {purchaseDate ? format(purchaseDate, 'd MMM yyyy') : 'N/A'}</p>
          </div>
        </div>
        <div className="flex w-full md:w-auto items-center gap-2">
            <Button onClick={() => router.push(`/master-management/${business.id}/receipt`)} variant="outline">
              View Purchase Receipt
            </Button>
            {/* The dialog will be here */}
            <AddInvoiceDialog businessId={business.id} />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Client Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            <div className="grid gap-1.5"><p className="text-muted-foreground">Contact Person</p><p className="font-medium">{business.contactPerson}</p></div>
            <div className="grid gap-1.5"><p className="text-muted-foreground">Email</p><p className="font-medium">{business.email}</p></div>
            <div className="grid gap-1.5"><p className="text-muted-foreground">Phone</p><p className="font-medium">{business.phone}</p></div>
            <div className="grid gap-1.5 sm:col-span-2 md:col-span-3"><p className="text-muted-foreground">Address</p><p className="font-medium">{business.address}, Guyana</p></div>
            <div className="grid gap-1.5"><p className="text-muted-foreground">License Key</p><p className="font-mono text-xs">{business.licenseKey}</p></div>
          </div>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
          <CardDescription>A list of all invoices for {business.name}.</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={invoiceColumns}
            data={invoices || []}
            filterColumn="description"
            filterPlaceholder="Filter by description..."
          />
        </CardContent>
      </Card>

    </div>
  );
}