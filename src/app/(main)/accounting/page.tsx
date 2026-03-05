
'use client';

import { useMemo, useState, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, TrendingUp, DollarSign, Scale, Percent, Plus, Trash2, Save, ShoppingCart, Hash } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { v4 as uuidv4 } from 'uuid';
import { logActivity } from '@/lib/activity-log';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { AccountingEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

const ledgerSchema = z.object({
  sheetNumber: z.string().optional(),
  date: z.string().min(1, 'Date is required'),
  amountDwt: z.coerce.number().min(0, 'Must be positive'),
  taxRoyalty: z.coerce.number().min(0, 'Must be positive'),
  total: z.coerce.number().min(0, 'Must be positive'), // Total Paid
  totalSold: z.coerce.number().min(0, 'Must be positive'), // Total Sold
  profit: z.coerce.number(),
});

type LedgerFormData = z.infer<typeof ledgerSchema>;

export default function AccountingPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [isDialogOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ledgerQuery = useMemoFirebase(() => 
    firestore ? collection(firestore, 'accounting_ledger') : null, 
    [firestore]
  );

  const { data: rawEntries, isLoading } = useCollection<AccountingEntry>(ledgerQuery);

  const ledgerEntries = useMemo(() => {
    if (!rawEntries) return [];
    return [...rawEntries].sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeB - timeA;
    });
  }, [rawEntries]);

  const form = useForm<LedgerFormData>({
    resolver: zodResolver(ledgerSchema),
    defaultValues: {
      sheetNumber: '',
      date: format(new Date(), 'yyyy-MM-dd'),
      amountDwt: 0,
      taxRoyalty: 0,
      total: 0,
      totalSold: 0,
      profit: 0,
    },
  });

  // Profit Auto-calculation Logic
  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      if (type !== 'change' || !name) return;
      
      if (['total', 'totalSold'].includes(name)) {
        const totalPaid = parseFloat(String(values.total) || '0');
        const totalSold = parseFloat(String(values.totalSold) || '0');
        const profit = totalSold - totalPaid;
        form.setValue('profit', parseFloat(profit.toFixed(2)));
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const onSubmit = async (values: LedgerFormData) => {
    if (!firestore || !user) return;
    setIsSubmitting(true);
    const entryId = uuidv4();

    try {
      await setDoc(doc(firestore, 'accounting_ledger', entryId), {
        ...values,
        id: entryId,
        createdAt: serverTimestamp(),
      });

      logActivity({
        firestore,
        user,
        action: 'create',
        entityType: 'User',
        entityId: entryId,
        details: `Added ledger entry [Sheet: ${values.sheetNumber || 'N/A'}] for ${values.date}. Paid: ${formatCurrency(values.total)}, Sold: ${formatCurrency(values.totalSold)}, Profit: ${formatCurrency(values.profit)}`
      });

      toast({ title: "Entry Added", description: "The record has been saved to the ledger." });
      setIsOpen(false);
      form.reset({
        sheetNumber: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        amountDwt: 0,
        taxRoyalty: 0,
        total: 0,
        totalSold: 0,
        profit: 0,
      });
    } catch (e) {
      toast({ variant: 'destructive', title: "Error", description: "Failed to save entry." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!firestore || !user) return;
    try {
      await deleteDoc(doc(firestore, 'accounting_ledger', id));
      logActivity({
        firestore,
        user,
        action: 'delete',
        entityType: 'User',
        entityId: id,
        details: `Deleted ledger entry`
      });
      toast({ title: "Entry Deleted" });
    } catch (e) {
      toast({ variant: 'destructive', title: "Error", description: "Failed to delete entry." });
    }
  };

  const columns: ColumnDef<AccountingEntry>[] = useMemo(() => [
    {
      accessorKey: 'sheetNumber',
      header: 'Sheet #',
      cell: ({ row }) => <div className="font-mono text-xs">{row.original.sheetNumber || 'N/A'}</div>,
    },
    {
      accessorKey: 'date',
      header: 'Date',
    },
    {
      accessorKey: 'amountDwt',
      header: () => <div className="text-right">Amount DWT</div>,
      cell: ({ row }) => <div className="text-right font-mono">{row.original.amountDwt.toFixed(2)}</div>,
    },
    {
      accessorKey: 'taxRoyalty',
      header: () => <div className="text-right">Tax & Royalty</div>,
      cell: ({ row }) => <div className="text-right text-muted-foreground">{formatCurrency(row.original.taxRoyalty)}</div>,
    },
    {
      accessorKey: 'total',
      header: () => <div className="text-right">Total Paid</div>,
      cell: ({ row }) => <div className="text-right font-medium">{formatCurrency(row.original.total)}</div>,
    },
    {
      accessorKey: 'totalSold',
      header: () => <div className="text-right">Total Sold</div>,
      cell: ({ row }) => <div className="text-right font-medium text-blue-600 dark:text-blue-400">{formatCurrency(row.original.totalSold || 0)}</div>,
    },
    {
      accessorKey: 'profit',
      header: () => <div className="text-right">Profit</div>,
      cell: ({ row }) => (
        <div className={cn(
            "text-right font-semibold",
            row.original.profit >= 0 ? "text-green-600 dark:text-green-400" : "text-destructive"
        )}>
          {formatCurrency(row.original.profit)}
        </div>
      ),
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <div className="text-right">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Ledger Entry?</AlertDialogTitle>
                <AlertDialogDescription>This will permanently remove this entry from your accounting logs.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => handleDelete(row.original.id)} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ),
    },
  ], [firestore, user]);

  const summary = useMemo(() => {
    if (!ledgerEntries) return { totalDwt: 0, totalTaxRoyalty: 0, totalPaid: 0, totalSold: 0, totalProfit: 0 };

    return ledgerEntries.reduce((acc, entry) => {
      return {
        totalDwt: acc.totalDwt + (entry.amountDwt || 0),
        totalTaxRoyalty: acc.totalTaxRoyalty + (entry.taxRoyalty || 0),
        totalPaid: acc.totalPaid + (entry.total || 0),
        totalSold: acc.totalSold + (entry.totalSold || 0),
        totalProfit: acc.totalProfit + (entry.profit || 0),
      };
    }, { totalDwt: 0, totalTaxRoyalty: 0, totalPaid: 0, totalSold: 0, totalProfit: 0 });
  }, [ledgerEntries]);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end items-center gap-4">
        <Dialog open={isDialogOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button size="lg">
              <Plus className="mr-2 h-5 w-5" />
              Add Ledger Entry
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>New Ledger Entry</DialogTitle>
              <DialogDescription>Manually enter financial data. Profit is auto-calculated.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                <FormField
                  control={form.control}
                  name="sheetNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sheet Number</FormLabel>
                      <FormControl><Input placeholder="e.g. Sheet 1" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Transaction Date</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="amountDwt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount DWT</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="taxRoyalty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tax & Royalty (GYD/USD)</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                    <FormField
                    control={form.control}
                    name="total"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Total Paid</FormLabel>
                        <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                    <FormField
                    control={form.control}
                    name="totalSold"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>Total Sold</FormLabel>
                        <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                </div>
                <FormField
                  control={form.control}
                  name="profit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Calculated Profit</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} readOnly className="bg-muted font-bold" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter className="pt-4">
                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save to Ledger
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Amount DWT</CardTitle>
            <Scale className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalDwt.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Cumulative weight</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Tax & Royalty</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalTaxRoyalty)}</div>
            <p className="text-xs text-muted-foreground">Manual deductions</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Paid</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalPaid)}</div>
            <p className="text-xs text-muted-foreground">Total outgoings</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Sold</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(summary.totalSold)}</div>
            <p className="text-xs text-muted-foreground">Gross income</p>
          </CardContent>
        </Card>
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className={cn(
                "text-2xl font-bold",
                summary.totalProfit >= 0 ? "text-primary" : "text-destructive"
            )}>{formatCurrency(summary.totalProfit)}</div>
            <p className="text-xs text-muted-foreground">Net earnings</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Accounting Ledger</CardTitle>
          <CardDescription>Manually entered financial records. Profit is calculated as (Sold - Paid).</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable 
            columns={columns} 
            data={ledgerEntries || []} 
            filterColumn="date"
            filterPlaceholder="Search by date..."
          />
        </CardContent>
      </Card>
    </div>
  );
}
