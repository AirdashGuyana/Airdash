
'use client';

import { Transaction, Queue } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { Loader2, Printer } from 'lucide-react';
import { format, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

function QueueItem({ transactionId }: { transactionId: string }) {
    const firestore = useFirestore();

    const transactionRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'transactions', transactionId);
    }, [firestore, transactionId]);

    const { data: transaction, isLoading } = useDoc<Transaction>(transactionRef);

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
    
    const transactionDate = transaction.createdAt?.seconds 
        ? format(new Date(transaction.createdAt.seconds * 1000), 'd MMM yyyy, h:mm a')
        : (isValid(new Date(transaction.date)) ? format(new Date(transaction.date), 'd MMM yyyy') : transaction.date);


    return (
        <Card className="flex flex-col">
            <CardHeader>
                <CardTitle className="text-lg">{transaction.customerName}</CardTitle>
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
                 <Button asChild size="sm" className="w-full" target="_blank">
                    <Link href={`/transactions/${transaction.id}/print`}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print
                    </Link>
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
             <Button asChild size="lg" disabled={!hasItemsInQueue} target="_blank">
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
