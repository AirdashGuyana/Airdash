
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { doc, collection, query, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, FilePenLine, ArrowLeft } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { transactionColumns } from './transaction-columns';
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

export default function CustomerDetailsPage() {
  const { customerId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();

  const customerRef = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return doc(firestore, 'customers', customerId as string);
  }, [firestore, customerId]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return query(collection(firestore, 'transactions'), where('customerId', '==', customerId));
  }, [firestore, customerId]);

  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isCustomerLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10" />
            <Skeleton className="h-8 w-48" />
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-32" />
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-3">
             <Skeleton className="h-32 w-full" />
             <div className="md:col-span-2 grid gap-4">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-3/4" />
             </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-48" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-48 w-full" />
          </CardContent>
        </Card>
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
        <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
                 <Button onClick={() => router.back()} variant="outline" size="icon" className="h-9 w-9">
                    <ArrowLeft className="h-5 w-5" />
                    <span className="sr-only">Back</span>
                </Button>
                <h1 className="text-2xl font-semibold md:text-3xl">{customer.name}</h1>
            </div>
            <Button onClick={() => router.push(`/customers/${customerId}/edit`)}>
                <FilePenLine className="mr-2 h-4 w-4" />
                Edit Customer
            </Button>
        </div>
      
      <Card>
        <CardHeader>
            <CardTitle>Customer Information</CardTitle>
            <CardDescription>Personal and identification details.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-8 md:grid-cols-3">
            {customer.idImageUrl ? (
                 <Dialog>
                    <DialogTrigger asChild>
                       <div className="relative aspect-[3/4] w-full max-w-xs cursor-pointer overflow-hidden rounded-lg border shadow-sm mx-auto md:mx-0">
                           <Image src={customer.idImageUrl} alt="Customer ID" fill objectFit="cover" />
                       </div>
                    </DialogTrigger>
                    <DialogContent className="max-w-xl">
                        <DialogHeader>
                            <DialogTitle>Customer ID: {customer.idNumber}</DialogTitle>
                        </DialogHeader>
                        <div className="relative mx-auto w-full max-w-md aspect-[3/4] overflow-hidden rounded-md">
                           <Image src={customer.idImageUrl} alt="Customer ID" fill objectFit="contain" />
                        </div>
                    </DialogContent>
                 </Dialog>
            ) : (
                <div className="aspect-[3/4] w-full max-w-xs flex items-center justify-center rounded-lg bg-muted text-muted-foreground mx-auto md:mx-0">
                    <span>No ID Image</span>
                </div>
            )}

            <div className="md:col-span-2 grid gap-y-4 text-sm">
                <div className="grid grid-cols-2 gap-2">
                    <p className="font-medium text-muted-foreground">Address</p>
                    <p className="col-span-2">{customer.address}</p>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-2">
                    <p className="font-medium text-muted-foreground">ID Type</p>
                    <p>{customer.idType}</p>
                </div>
                 <Separator />
                <div className="grid grid-cols-2 gap-2">
                    <p className="font-medium text-muted-foreground">ID Number</p>
                    <p>{customer.idNumber}</p>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-2">
                    <p className="font-medium text-muted-foreground">TIN</p>
                    <p>{customer.tin}</p>
                </div>
                <Separator />
                <div className="grid grid-cols-1 gap-2">
                    <p className="font-medium text-muted-foreground">SD Numbers</p>
                    <div className="flex flex-wrap gap-2">
                        {customer.sdNumbers?.map(sd => (
                            <Badge key={sd} variant="secondary">{sd}</Badge>
                        ))}
                    </div>
                </div>
            </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Transaction History</CardTitle>
          <CardDescription>A list of all transactions for {customer.name}.</CardDescription>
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
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
