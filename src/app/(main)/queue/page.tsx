
'use client';

import { Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, orderBy, updateDoc, doc } from 'firebase/firestore';
import { Loader2, Printer, CheckCircle } from 'lucide-react';
import { format, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

function QueueItem({ transaction }: { transaction: Transaction }) {
    const firestore = useFirestore();
    const { toast } = useToast();
    const { user } = useUser();

    const markAsPrinted = async () => {
        if (!firestore) return;
        const txRef = doc(firestore, 'transactions', transaction.id);
        try {
            await updateDoc(txRef, { isPrinted: true });

            logActivity({
              firestore,
              user,
              action: 'update',
              entityType: 'Transaction',
              entityId: transaction.id,
              details: `Marked transaction for ${transaction.customerName} as printed from queue.`
            });

            toast({
                title: "Transaction Updated",
                description: "Marked as printed and removed from queue.",
            });
        } catch (error) {
            toast({
                variant: 'destructive',
                title: "Error",
                description: "Could not update transaction.",
            });
        }
    };
    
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
                 <Button asChild size="sm" className="w-full">
                    <Link href={`/transactions/${transaction.id}/print`}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print
                    </Link>
                </Button>
                 <Button variant="outline" size="sm" className="w-full" onClick={markAsPrinted}>
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Mark Printed
                </Button>
            </CardFooter>
        </Card>
    )
}


export default function QueuePage() {
  const firestore = useFirestore();

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
        collection(firestore, 'transactions'), 
        where('isPrinted', '==', false), 
        orderBy('createdAt', 'desc')
    );
  }, [firestore]);

  const { data: transactions, isLoading } = useCollection<Transaction>(transactionsQuery);

  return (
     <div className="space-y-6">
        <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Receipt Print Queue</h1>
            <p className="text-muted-foreground">
                Transactions waiting for their physical receipt to be printed. They are removed automatically after printing.
            </p>
        </div>

        {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        ) : (
            transactions && transactions.length > 0 ? (
                 <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {transactions.map(tx => (
                        <QueueItem key={tx.id} transaction={tx} />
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
