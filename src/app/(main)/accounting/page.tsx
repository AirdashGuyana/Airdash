
'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, doc, setDoc, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, TrendingUp, DollarSign, Scale, Percent, Plus, Trash2, CalendarIcon } from 'lucide-react';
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

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

const ledgerSchema = z.object({
  date: z.string().min(1, 'Date is required'),
  amountDwt: z.coerce.number().min(0, 'Must be positive'),
  taxRoyalty: z.coerce.number().min(0, 'Must be positive'),
  total: z.coerce.number().min(0, 'Must be positive'),
  profit: z.coerce.number().min(0, 'Must be positive'),
});

type LedgerFormData = z.infer<typeof ledgerSchema>;

interface LedgerEntry extends LedgerFormData {
  id: string;
  createdAt: any;
}

export default function AccountingPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [isDialogOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ledgerQuery = useMemoFirebase(() => 
    firestore ? query(collection(firestore, 'accounting_ledger'), orderBy('createdAt', 'desc')) : null, 
    [firestore]
  );

  const { data: ledgerEntries, isLoading } = useCollection<LedgerEntry>(ledgerQuery);

  const form = useForm<LedgerFormData>({
    resolver: zodResolver(ledgerSchema),
    defaultValues: {
      date: format(new Date(), 'yyyy-MM-dd'),
      amountDwt: 0,
      taxRoyalty: 0,
      total: 0,
      profit: 0,
    },
  });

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
        entityType: 'Accounting',
        entityId: entryId,
        details: `Manually added ledger entry for ${values.date} totaling ${formatCurrency(values.total)}`
      });

      toast({ title: "Entry Added", description: "The record has been saved to the ledger." });
      setIsOpen(false);
      form.reset({
        date: format(new Date(), 'yyyy-MM-dd'),
        amountDwt: 0,
        taxRoyalty: 0,
        total: 0,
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
        entityType: 'Accounting',
        entityId: id,
        details: `Deleted ledger entry`
      });
      toast({ title: "Entry Deleted" });
    } catch (e) {
      toast({ variant: 'destructive', title: "Error", description: "Failed to delete entry." });
    }
  };

  const columns: ColumnDef<LedgerEntry>[] = useMemo(() => [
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
      header: () => <div className="text-right">Total</div>,
      cell: ({ row }) => <div className="text-right font-medium">{formatCurrency(row.original.total)}</div>,
    },
    {
      accessorKey: 'profit',
      header: () => <div className="text-right">Profit</div>,
      cell: ({ row }) => (
        <div className="text-right font-semibold text-green-600 dark:text-green-400">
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
    if (!ledgerEntries) return { totalDwt: 0, totalTaxRoyalty: 0, totalPaid: 0, totalProfit: 0 };

    return ledgerEntries.reduce((acc, entry) => {
      return {
        totalDwt: acc.totalDwt + (entry.amountDwt || 0),
        totalTaxRoyalty: acc.totalTaxRoyalty + (entry.taxRoyalty || 0),
        totalPaid: acc.totalPaid + (entry.total || 0),
        totalProfit: acc.totalProfit + (entry.profit || 0),
      };
    }, { totalDwt: 0, totalTaxRoyalty: 0, totalPaid: 0, totalProfit: 0 });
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
              <DialogDescription>Manually enter financial data into the accounting ledger.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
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
                  name="profit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Profit</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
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

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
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
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{formatCurrency(summary.totalProfit)}</div>
            <p className="text-xs text-muted-foreground">Grand total earnings</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Accounting Ledger</CardTitle>
          <CardDescription>Manually entered financial records. All totals are calculated automatically based on your entries below.</CardDescription>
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

function Save({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}
