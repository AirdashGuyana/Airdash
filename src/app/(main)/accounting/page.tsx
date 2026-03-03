'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Transaction } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, TrendingUp, DollarSign, Scale, Percent } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { format, parse, isValid } from 'date-fns';

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

export default function AccountingPage() {
  const firestore = useFirestore();

  const transactionsQuery = useMemoFirebase(() => 
    firestore ? query(collection(firestore, 'transactions'), orderBy('createdAt', 'desc')) : null, 
    [firestore]
  );

  const { data: transactions, isLoading } = useCollection<Transaction>(transactionsQuery);

  const columns: ColumnDef<Transaction>[] = useMemo(() => [
    {
      accessorKey: 'date',
      header: 'Transaction Date',
      cell: ({ row }) => {
        const dateStr = row.getValue('date') as string;
        try {
          let date: Date;
          if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
            date = parse(dateStr, 'dd.MM.yyyy', new Date());
          } else {
            date = new Date(dateStr);
          }
          return isValid(date) ? format(date, 'd MMM yyyy, h:mm a') : dateStr;
        } catch {
          return dateStr;
        }
      },
    },
    {
      accessorKey: 'amountDwt',
      header: () => <div className="text-right">Amount DWT</div>,
      cell: ({ row }) => <div className="text-right font-mono">{row.original.amountDwt.toFixed(2)}</div>,
    },
    {
      id: 'taxAndRoyalty',
      header: () => <div className="text-right">Tax & Royalty</div>,
      cell: ({ row }) => {
        const taxAndRoyalty = (row.original.r || 0) + (row.original.t || 0);
        return <div className="text-right text-muted-foreground">{formatCurrency(taxAndRoyalty)}</div>;
      },
    },
    {
      accessorKey: 'total',
      header: () => <div className="text-right">Total Paid</div>,
      cell: ({ row }) => <div className="text-right font-medium">{formatCurrency(row.original.total)}</div>,
    },
    {
      id: 'profit',
      header: () => <div className="text-right">Profit</div>,
      cell: ({ row }) => {
        const tx = row.original;
        // Profit calculation based on spread between US Rate and buying ER$
        // spread = usRate - er
        // profit = spread * (purchase value in USD)
        // purchase value in USD = (amountDwt * grossDwt) / usRate
        const spread = (tx.usRate || 0) - (tx.er || 0);
        const purchaseValueUSD = tx.usRate > 0 ? (tx.amountDwt * tx.grossDwt) / tx.usRate : 0;
        const profit = spread * purchaseValueUSD;
        
        return (
          <div className="text-right font-semibold text-green-600 dark:text-green-400">
            {formatCurrency(profit)}
          </div>
        );
      },
    },
  ], []);

  const summary = useMemo(() => {
    if (!transactions) return { totalDwt: 0, totalTaxRoyalty: 0, totalProfit: 0 };

    return transactions.reduce((acc, tx) => {
      const taxAndRoyalty = (tx.r || 0) + (tx.t || 0);
      
      const spread = (tx.usRate || 0) - (tx.er || 0);
      const purchaseValueUSD = tx.usRate > 0 ? (tx.amountDwt * tx.grossDwt) / tx.usRate : 0;
      const profit = spread * purchaseValueUSD;

      return {
        totalDwt: acc.totalDwt + (tx.amountDwt || 0),
        totalTaxRoyalty: acc.totalTaxRoyalty + taxAndRoyalty,
        totalProfit: acc.totalProfit + profit,
      };
    }, { totalDwt: 0, totalTaxRoyalty: 0, totalProfit: 0 });
  }, [transactions]);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Amount DWT</CardTitle>
            <Scale className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalDwt.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Cumulative weight processed</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Tax & Royalty</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalTaxRoyalty)}</div>
            <p className="text-xs text-muted-foreground">Total deductions (7.5%)</p>
          </CardContent>
        </Card>
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{formatCurrency(summary.totalProfit)}</div>
            <p className="text-xs text-muted-foreground">Estimated spread earnings</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Accounting Ledger</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable 
            columns={columns} 
            data={transactions || []} 
            filterColumn="date"
            filterPlaceholder="Search by date..."
          />
        </CardContent>
      </Card>
    </div>
  );
}
