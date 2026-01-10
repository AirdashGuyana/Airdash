
'use client';

import { useParams } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { doc, collection, query, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Loader2 } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { transactionColumns } from './transaction-columns';
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export default function CustomerDetailsPage() {
  const { customerId } = useParams();
  const firestore = useFirestore();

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

  if (isCustomerLoading || areTransactionsLoading) {
    return (
      <div className="space-y-8">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-4 w-48" />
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
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>{customer.name}</CardTitle>
          <CardDescription>Customer Details</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="font-medium">Address</p>
            <p className="text-muted-foreground">{customer.address}</p>
          </div>
          <div>
            <p className="font-medium">ID Information</p>
            <p className="text-muted-foreground">
              {customer.idType}: {customer.idNumber}
            </p>
          </div>
          <div>
            <p className="font-medium">TIN</p>
            <p className="text-muted-foreground">{customer.tin}</p>
          </div>
          <div>
            <p className="font-medium">SD Number</p>
            <p className="text-muted-foreground">{customer.sdNumber}</p>
          </div>
          {customer.idImageUrl && (
             <div>
                <p className="font-medium">ID Document</p>
                 <Dialog>
                    <DialogTrigger asChild>
                       <Button variant="link" className="p-0 h-auto">View Image</Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-3xl">
                        <DialogHeader>
                            <DialogTitle>Customer ID</DialogTitle>
                        </DialogHeader>
                        <div className="relative w-full aspect-[9/16] overflow-hidden rounded-md">
                           <Image src={customer.idImageUrl} alt="Customer ID" layout="fill" objectFit="contain" />
                        </div>
                    </DialogContent>
                 </Dialog>
             </div>
          )}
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
