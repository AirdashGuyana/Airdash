'use client';

import { useEffect, useState } from 'react';
import { useCustomerAuth } from '../customer-auth';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction } from '@/lib/types';
import { Loader2, Printer } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DataTable } from '@/components/data-table';
import { useCollection } from '@/firebase/firestore/use-collection';
import { customerTransactionColumns } from './customer-transaction-columns';

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

export default function CustomerDashboardPage() {
  const [customerId, setCustomerId] = useState<string | null>(null);
  const firestore = useFirestore();

  useEffect(() => {
    setCustomerId(sessionStorage.getItem('customerId'));
  }, []);

  const customerRef = useMemoFirebase(() => customerId ? doc(firestore, 'customers', customerId) : null, [firestore, customerId]);
  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return query(collection(firestore, 'transactions'), where('customerId', '==', customerId));
  }, [firestore, customerId]);

  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isCustomerLoading || areTransactionsLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!customer) {
    return <div>Could not load customer data. Please try logging in again.</div>;
  }

  return (
    <div className="space-y-6">
        <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Welcome, {toTitleCase(customer.name)}</h1>
            <p className="text-muted-foreground">Here is a summary of your account and transaction history.</p>
        </div>
        
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
         <div className="xl:col-span-2 space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Your Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                     <div className="grid gap-1.5">
                        <p className="text-muted-foreground">Account Number</p>
                        <p className="font-medium">{customer.accountNumber}</p>
                     </div>
                     <div className="grid gap-1.5">
                        <p className="text-muted-foreground">Contact Number</p>
                        <p className="font-medium">{customer.phoneNumber || 'N/A'}</p>
                     </div>
                      <div className="grid gap-1.5">
                        <p className="text-muted-foreground">Address</p>
                        <p className="font-medium">{customer.address}, Guyana</p>
                     </div>
                    <Separator />
                     <div className="grid gap-1.5">
                        <p className="text-muted-foreground">ID Number</p>
                        <p className="font-medium">{customer.idNumber} ({customer.idType})</p>
                     </div>
                     <div className="grid gap-1.5">
                        <p className="text-muted-foreground">TIN</p>
                        <p className="font-medium">{customer.tin}</p>
                     </div>
                    <Separator />
                    <div className="grid gap-2">
                        <p className="text-muted-foreground">Your SD Numbers</p>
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
                <CardHeader><CardTitle>Your ID</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-1 gap-4">
                     <div className="space-y-2">
                        <p className="text-sm font-medium">Front</p>
                        {customer.idImageUrlFront ? (
                            <Dialog>
                                <DialogTrigger asChild>
                                <div className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-lg border shadow-sm">
                                    <Image src={customer.idImageUrlFront} alt="Your ID Front" fill className="object-cover" />
                                </div>
                                </DialogTrigger>
                                <DialogContent className="max-w-2xl w-full">
                                    <div className="relative mx-auto w-full max-w-xl aspect-[16/9] overflow-hidden rounded-md">
                                    <Image src={customer.idImageUrlFront} alt="Your ID Front" fill className="object-contain" />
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
                                    <Image src={customer.idImageUrlBack} alt="Your ID Back" fill className="object-cover" />
                                </div>
                                </DialogTrigger>
                                <DialogContent className="max-w-2xl w-full">
                                    <div className="relative mx-auto w-full max-w-xl aspect-[16/9] overflow-hidden rounded-md">
                                    <Image src={customer.idImageUrlBack} alt="Your ID Back" fill className="object-contain" />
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
         </div>
        <div className="xl:col-span-3">
             <Card>
                <CardHeader>
                <CardTitle>Transaction History</CardTitle>
                <CardDescription>A list of all your transactions.</CardDescription>
                </CardHeader>
                <CardContent>
                    <DataTable
                        columns={customerTransactionColumns}
                        data={transactions || []}
                        filterColumn="date"
                        filterPlaceholder="Filter by date..."
                    />
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}