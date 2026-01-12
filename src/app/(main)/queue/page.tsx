
'use client';

import { Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Loader2, Printer } from 'lucide-react';
import { format, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';

const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    try {
      if (dateStr.includes('.')) {
        const [day, month, year] = dateStr.split('.');
        const parsedDate = new Date(`${year}-${month}-${day}T12:00:00Z`);
        if (isValid(parsedDate)) {
          return format(parsedDate, 'd MMMM yyyy, h:mm a');
        }
      }
      const parsedDate = new Date(dateStr);
      if (isValid(parsedDate)) {
        return format(parsedDate, 'd MMMM yyyy, h:mm a');
      }
      return dateStr;
    } catch (e) {
      return dateStr;
    }
};

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

export default function QueuePage() {
  const firestore = useFirestore();

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'transactions'), orderBy('createdAt', 'desc'), limit(50));
  }, [firestore]);

  const { data: transactions, isLoading } = useCollection<Transaction>(transactionsQuery);

  return (
     <div className="space-y-6">
        <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Transaction Queue</h1>
            <p className="text-muted-foreground">
            A live view of the most recent transactions.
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
                        <Card key={tx.id} className="flex flex-col">
                            <CardHeader>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <CardTitle className="text-lg">{tx.customerName}</CardTitle>
                                        <CardDescription>
                                            {tx.createdAt?.seconds ? format(new Date(tx.createdAt.seconds * 1000), 'd MMM yyyy, h:mm a') : formatDate(tx.date)}
                                        </CardDescription>
                                    </div>
                                     <Button asChild variant="ghost" size="icon">
                                        <Link href={`/transactions/${tx.id}/print`}>
                                            <Printer className="h-4 w-4" />
                                            <span className="sr-only">Print Receipt</span>
                                        </Link>
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-3 flex-grow">
                                <Separator />
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Amount (DWT)</span>
                                    <span className="font-medium">{tx.amountDwt.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Price (DWT)</span>
                                    <span className="font-medium">{formatCurrency(tx.priceDwt)}</span>
                                </div>
                                 <Separator />
                                <div className="flex justify-between text-lg font-bold">
                                    <span className="text-foreground">Total</span>
                                    <span>{formatCurrency(tx.total)}</span>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16">
                    <p className="text-lg text-muted-foreground">The queue is empty.</p>
                    <p className="text-sm text-muted-foreground">New transactions will appear here as they are created.</p>
                </div>
            )
        )}
    </div>
  );
}
