

'use client';

import { Transaction, Queue } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc, arrayRemove } from 'firebase/firestore';
import { Loader2, Printer } from 'lucide-react';
import { format, isValid, parse } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { useState } from 'react';

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

function QueueItem({ transactionId }: { transactionId: string }) {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const [isPrinting, setIsPrinting] = useState(false);

    const transactionRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'transactions', transactionId);
    }, [firestore, transactionId]);

    const { data: transaction, isLoading } = useDoc<Transaction>(transactionRef);

    const handlePrintAndRemove = async () => {
        if (!firestore || !transaction || !user) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not process print request.' });
            return;
        }

        setIsPrinting(true);

        const queueRef = doc(firestore, 'queues', 'print_queue');
        const txRef = doc(firestore, 'transactions', transaction.id);

        try {
             await Promise.all([
                updateDoc(queueRef, { transactionIds: arrayRemove(transaction.id) }),
                updateDoc(txRef, { isPrinted: true })
            ]);

            logActivity({
              firestore,
              user,
              action: 'update',
              entityType: 'Transaction',
              entityId: transaction.id,
              details: `Printed receipt for ${transaction.customerName} and removed from queue.`
            });
            
            // Open print window after successful DB update
            window.open(`/transactions/${transaction.id}/print`, '_blank');

        } catch (error) {
            console.error("Failed to update print status or queue:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update print status.' });
        } finally {
            // No need to set isPrinting to false, as the component will unmount
        }
    };


    if (isLoading) {
        return (
            <Card>
                <CardHeader><div className="h-5 w-3/4 rounded-md bg-muted animate-pulse" /></CardHeader>
                <CardContent className="space-y-3"><div className="h-12 w-full rounded-md bg-muted animate-pulse" /></CardContent>
                <CardFooter className="flex gap-2">
                    <div className="h-10 w-full rounded-md bg-muted animate-pulse" />
                </CardFooter>
            </Card>
        )
    }

    if (!transaction) {
        return null; // Or some placeholder for a transaction that couldn't be fetched
    }
    
    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'No date';
        try {
            let date: Date;
            if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }
            if (!isValid(date)) {
                return dateStr;
            }
            return format(date, 'd MMMM yyyy, h:mm a');
        } catch {
            return dateStr;
        }
    };

    const transactionDate = transaction.createdAt?.seconds 
        ? format(new Date(transaction.createdAt.seconds * 1000), 'd MMM yyyy, h:mm a')
        : formatDate(transaction.date);


    return (
        <Card className="flex flex-col">
            <CardHeader>
                <CardTitle className="text-lg">{toTitleCase(transaction.customerName)}</CardTitle>
                <CardDescription>{transactionDate}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 flex-grow">
                <Separator />
                <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total</span>
                    <span className="font-bold">{formatCurrency(transaction.total)}</span>
                </div>
                <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">District</span>
                    <span className="font-medium">{transaction.district}</span>
                </div>
                 <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">SD Number</span>
                    <span className="font-medium">{transaction.sdNumber}</span>
                </div>
            </CardContent>
            <CardFooter className="flex gap-2">
                 <Button onClick={handlePrintAndRemove} size="sm" className="w-full" disabled={isPrinting}>
                    {isPrinting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                    Print & Remove
                </Button>
            </CardFooter>
        </Card>
    )
}


export default function QueuePage() {
  const firestore = useFirestore();

  const queueRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'queues', 'print_queue');
  }, [firestore]);

  const { data: queue, isLoading } = useDoc<Queue>(queueRef);
  const hasItemsInQueue = queue && queue.transactionIds && queue.transactionIds.length > 0;

  return (
     <div className="space-y-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Receipt Print Queue</h1>
                <p className="text-muted-foreground">
                    Transactions waiting for their physical receipt to be printed.
                </p>
            </div>
             <Button asChild size="lg" disabled={!hasItemsInQueue} >
                <Link href="/queue/print-all">
                    <Printer className="mr-2 h-5 w-5" />
                    Print All Queued Receipts
                </Link>
            </Button>
        </div>

        {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        ) : (
            hasItemsInQueue ? (
                 <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {queue.transactionIds.map(txId => (
                        <QueueItem key={txId} transactionId={txId} />
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 border-2 border-dashed rounded-lg">
                    <h3 className="text-xl font-semibold">The print queue is empty!</h3>
                    <p className="text-muted-foreground mt-2">New transactions will appear here ready for printing.</p>
                </div>
            )
        )}
    </div>
  );
}
