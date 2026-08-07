
'use client';

import { useMemo, useState, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2, TrendingUp, DollarSign, Scale, Percent, Plus, Trash2, Save, ShoppingCart, Hash, Pencil, FileSpreadsheet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { AccountingEntry, Transaction } from '@/lib/types';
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
  const [selectedEntry, setSelectedEntry] = useState<AccountingEntry | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsold' | 'sold'>('all');
  const [mobileSearch, setMobileSearch] = useState('');

  const ledgerQuery = useMemoFirebase(() => 
    firestore ? collection(firestore, 'accounting_ledger') : null, 
    [firestore]
  );
  const injectionsQuery = useMemoFirebase(() => 
    firestore ? collection(firestore, 'ggb_injections') : null, 
    [firestore]
  );
  const transactionsQuery = useMemoFirebase(() => 
    firestore ? collection(firestore, 'transactions') : null, 
    [firestore]
  );

  const { data: rawEntries, isLoading: isLedgerLoading } = useCollection<AccountingEntry>(ledgerQuery);
  const { data: rawInjections, isLoading: isInjectionsLoading } = useCollection<any>(injectionsQuery);
  const { data: transactions, isLoading: isTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  const isLoading = isLedgerLoading || isInjectionsLoading || isTransactionsLoading;

  const ledgerEntries = useMemo(() => {
    if (!rawEntries) return [];

    // Map of accounting ledger overrides/entries
    const ledgerMap = new Map(rawEntries.map(e => [e.id, e]));

    // 1. Process GGB Injections
    const mergedInjections = (rawInjections || []).map((inj): AccountingEntry => {
      const linkedEntry = ledgerMap.get(inj.id);
      
      // Calculate tax and royalty from transactions matching this injection
      let calculatedTaxRoyalty = 0;
      if (transactions && inj.transactionIds) {
        const txIdSet = new Set(inj.transactionIds);
        transactions.forEach(tx => {
          if (txIdSet.has(tx.id)) {
            calculatedTaxRoyalty += Number(tx.r || 0) + Number(tx.t || 0);
          }
        });
      }

      const totalPaid = Number(inj.totalAmount || 0);
      const totalSold = linkedEntry ? Number(linkedEntry.totalSold || 0) : 0;
      
      return {
        id: inj.id,
        sheetNumber: linkedEntry?.sheetNumber || '',
        ggbExtractNumber: inj.extractNumber || '',
        date: inj.createdAt?.seconds 
          ? format(new Date(inj.createdAt.seconds * 1000), 'yyyy-MM-dd')
          : (linkedEntry?.date || format(new Date(), 'yyyy-MM-dd')),
        amountDwt: Number(inj.totalDwt || 0),
        taxRoyalty: calculatedTaxRoyalty || linkedEntry?.taxRoyalty || 0,
        total: totalPaid,
        totalSold: totalSold,
        profit: totalSold - totalPaid,
        createdAt: inj.createdAt || null,
        isGGB: true,
        status: totalSold > 0 ? 'sold' : 'unsold',
      };
    });

    // 2. Process purely manual entries (in accounting_ledger but not matching any injection)
    const injectionIds = new Set((rawInjections || []).map(inj => inj.id));
    const manualEntries = rawEntries
      .filter(e => !injectionIds.has(e.id))
      .map((e): AccountingEntry => ({
        ...e,
        isGGB: false,
        status: (e.totalSold || 0) > 0 ? 'sold' : 'unsold',
      }));

    // Combine and sort by date descending
    return [...mergedInjections, ...manualEntries].sort((a, b) => {
      const dateA = new Date(a.date).getTime() || 0;
      const dateB = new Date(b.date).getTime() || 0;
      return dateB - dateA;
    });
  }, [rawEntries, rawInjections, transactions]);

  const filteredEntries = useMemo(() => {
    if (statusFilter === 'all') return ledgerEntries;
    return ledgerEntries.filter(e => e.status === statusFilter);
  }, [ledgerEntries, statusFilter]);

  const mobileFilteredEntries = useMemo(() => {
    if (!mobileSearch) return filteredEntries;
    return filteredEntries.filter(e => e.date.toLowerCase().includes(mobileSearch.toLowerCase()));
  }, [filteredEntries, mobileSearch]);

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

    try {
      if (selectedEntry) {
        // Edit Mode: Update existing entry in Firestore
        await setDoc(doc(firestore, 'accounting_ledger', selectedEntry.id), {
          ...values,
          id: selectedEntry.id,
          createdAt: selectedEntry.createdAt || serverTimestamp(),
        });

        logActivity({
          firestore,
          user,
          action: 'update',
          entityType: 'User',
          entityId: selectedEntry.id,
          details: `Updated ledger entry [Sheet: ${values.sheetNumber || 'N/A'}] for ${values.date}. Paid: ${formatCurrency(values.total)}, Sold: ${formatCurrency(values.totalSold)}, Profit: ${formatCurrency(values.profit)}`
        });

        toast({ title: "Entry Updated", description: "Ledger entry has been successfully updated." });
      } else {
        // Add Mode: Create new entry in Firestore
        const entryId = uuidv4();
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
      }

      setIsOpen(false);
      setSelectedEntry(null);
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

  const handleEdit = (entry: AccountingEntry) => {
    setSelectedEntry(entry);
    form.reset({
      sheetNumber: entry.sheetNumber || '',
      date: entry.date,
      amountDwt: entry.amountDwt,
      taxRoyalty: entry.taxRoyalty,
      total: entry.total,
      totalSold: entry.totalSold || 0,
      profit: entry.profit,
    });
    setIsOpen(true);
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
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-xs font-semibold">
            {row.original.sheetNumber || '—'}
          </span>
          {row.original.isGGB && (
            <span className="text-[9px] text-muted-foreground leading-none">
              Extract: {row.original.ggbExtractNumber}
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const isSold = row.original.status === 'sold';
        return (
          <Badge variant="outline" className={cn(
            "text-[10px] font-bold uppercase tracking-wider",
            isSold 
              ? "bg-green-500/10 text-green-600 border-green-500/20 dark:bg-green-500/5 dark:text-green-400" 
              : "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:bg-amber-500/5 dark:text-amber-400"
          )}>
            {isSold ? 'Sold' : 'Pending Sale'}
          </Badge>
        );
      }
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
        <div className="text-right flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-primary hover:bg-primary/10"
            onClick={() => handleEdit(row.original)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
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
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 hidden sm:block">Accounting Actions</h2>
        <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsOpen(open); if(!open) setSelectedEntry(null); }}>
          <DialogTrigger asChild>
            <Button size="lg" className="w-full sm:w-auto font-bold rounded-xl" onClick={() => {
              setSelectedEntry(null);
              form.reset({
                sheetNumber: '',
                date: format(new Date(), 'yyyy-MM-dd'),
                amountDwt: 0,
                taxRoyalty: 0,
                total: 0,
                totalSold: 0,
                profit: 0,
              });
            }}>
              <Plus className="mr-2 h-5 w-5" />
              Add Ledger Entry
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{selectedEntry ? 'Edit Ledger Entry' : 'New Ledger Entry'}</DialogTitle>
              <DialogDescription>
                {selectedEntry
                  ? 'Update the selected sheet number or sales data. Profit is auto-calculated.'
                  : 'Manually enter financial data. Profit is auto-calculated.'}
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                {selectedEntry?.isGGB && (
                  <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 p-3 rounded-lg text-xs leading-relaxed flex flex-col gap-1 mb-2">
                    <span className="font-bold flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                      <FileSpreadsheet className="h-4 w-4" />
                      Auto-Synchronized GGB Sheet
                    </span>
                    Date, gold weight, tax, and payout values are locked to the generated GGB extract. Only sales values are editable.
                  </div>
                )}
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
                      <FormControl><Input type="date" {...field} readOnly={selectedEntry?.isGGB} className={cn(selectedEntry?.isGGB && "bg-muted cursor-not-allowed")} /></FormControl>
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
                      <FormControl><Input type="number" step="0.01" {...field} readOnly={selectedEntry?.isGGB} className={cn(selectedEntry?.isGGB && "bg-muted cursor-not-allowed")} /></FormControl>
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
                      <FormControl><Input type="number" step="0.01" {...field} readOnly={selectedEntry?.isGGB} className={cn(selectedEntry?.isGGB && "bg-muted cursor-not-allowed")} /></FormControl>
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
                        <FormControl><Input type="number" step="0.01" {...field} readOnly={selectedEntry?.isGGB} className={cn(selectedEntry?.isGGB && "bg-muted cursor-not-allowed")} /></FormControl>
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

      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 w-full">
        <Card className="border-border/40">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5 p-3.5 sm:p-6">
            <CardTitle className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Total DWT</CardTitle>
            <Scale className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-6 sm:pt-0">
            <div className="text-base sm:text-2xl font-bold font-mono">{summary.totalDwt.toFixed(2)}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5 sm:mt-1">Cumulative weight</p>
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5 p-3.5 sm:p-6">
            <CardTitle className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Tax & Royalty</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-6 sm:pt-0">
            <div className="text-base sm:text-2xl font-bold font-mono">{formatCurrency(summary.totalTaxRoyalty)}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5 sm:mt-1">Manual deductions</p>
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5 p-3.5 sm:p-6">
            <CardTitle className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Total Paid</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-6 sm:pt-0">
            <div className="text-base sm:text-2xl font-bold font-mono">{formatCurrency(summary.totalPaid)}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5 sm:mt-1">Total outgoings</p>
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5 p-3.5 sm:p-6">
            <CardTitle className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Total Sold</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-6 sm:pt-0">
            <div className="text-base sm:text-2xl font-bold font-mono">{formatCurrency(summary.totalSold)}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5 sm:mt-1">Gross income</p>
          </CardContent>
        </Card>
        <Card className="bg-primary/5 border-primary/20 col-span-2 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5 p-3.5 sm:p-6">
            <CardTitle className="text-xs font-semibold text-primary uppercase tracking-wider">Total Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-6 sm:pt-0">
            <div className={cn(
              "text-lg sm:text-2xl font-bold font-mono",
              summary.totalProfit >= 0 ? "text-primary" : "text-destructive"
            )}>{formatCurrency(summary.totalProfit)}</div>
            <p className="text-[10px] text-muted-foreground mt-0.5 sm:mt-1">Net earnings</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/40">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle>Accounting Ledger</CardTitle>
              <CardDescription>Compare gold purchases (GGB extracts) against sales reports to compute profit & loss.</CardDescription>
            </div>
            
            {/* Status Filter Tab Buttons */}
            <div className="flex w-full md:w-auto bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded-lg text-xs font-semibold select-none">
              <button
                onClick={() => setStatusFilter('all')}
                className={cn(
                  "flex-1 md:flex-none px-3.5 py-1.5 rounded-md transition-all text-center",
                  statusFilter === 'all' 
                    ? "bg-white dark:bg-zinc-800 shadow text-foreground font-bold" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                All Entries
              </button>
              <button
                onClick={() => setStatusFilter('unsold')}
                className={cn(
                  "flex-1 md:flex-none px-3.5 py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5",
                  statusFilter === 'unsold' 
                    ? "bg-white dark:bg-zinc-800 shadow text-amber-600 dark:text-amber-400 font-bold" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Pending
              </button>
              <button
                onClick={() => setStatusFilter('sold')}
                className={cn(
                  "flex-1 md:flex-none px-3.5 py-1.5 rounded-md transition-all flex items-center justify-center gap-1.5",
                  statusFilter === 'sold' 
                    ? "bg-white dark:bg-zinc-800 shadow text-green-600 dark:text-green-400 font-bold" 
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                Completed
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Desktop Table View */}
          <div className="hidden md:block">
            <DataTable 
              columns={columns} 
              data={filteredEntries} 
              filterColumn="date"
              filterPlaceholder="Search by date..."
            />
          </div>

          {/* Mobile Cards List View */}
          <div className="block md:hidden space-y-4">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search by date (yyyy-mm-dd)..."
                value={mobileSearch}
                onChange={(e) => setMobileSearch(e.target.value)}
                className="w-full text-xs font-mono"
              />
            </div>
            
            {mobileFilteredEntries.length === 0 ? (
              <div className="py-8 text-center rounded-xl bg-zinc-55/50 border border-dashed text-muted-foreground text-xs">
                No ledger records found matching date.
              </div>
            ) : (
              <div className="space-y-3">
                {mobileFilteredEntries.map((entry) => {
                  const isSold = entry.status === 'sold';
                  const profitVal = entry.profit || 0;
                  return (
                    <Card key={entry.id} className="border-border/40 p-4 bg-card/60 backdrop-blur-sm shadow-sm flex flex-col gap-3">
                      <div className="flex justify-between items-center pb-2 border-b border-border/10">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs font-black text-foreground">
                            {entry.sheetNumber || 'Manual Entry'}
                          </span>
                          {entry.isGGB && (
                            <span className="text-[9px] text-muted-foreground font-semibold leading-none">
                              Extract: {entry.ggbExtractNumber}
                            </span>
                          )}
                          <span className="text-[10px] text-muted-foreground mt-0.5 font-mono">{entry.date}</span>
                        </div>
                        <Badge variant="outline" className={cn(
                          "text-[9px] font-black uppercase tracking-wider px-2 py-0.5",
                          isSold 
                            ? "bg-green-500/10 text-green-600 border-green-500/20" 
                            : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                        )}>
                          {isSold ? 'Sold' : 'Pending'}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-[11px] font-mono">
                        <div className="flex justify-between border-r border-border/10 pr-2">
                          <span className="text-muted-foreground">Gold Weight:</span>
                          <span className="font-bold text-foreground">{entry.amountDwt.toFixed(2)} dwt</span>
                        </div>
                        <div className="flex justify-between pl-2">
                          <span className="text-muted-foreground">Tax & Roy:</span>
                          <span className="font-medium text-muted-foreground">{formatCurrency(entry.taxRoyalty)}</span>
                        </div>
                        <div className="flex justify-between border-r border-border/10 pr-2">
                          <span className="text-muted-foreground">Total Paid:</span>
                          <span className="font-bold text-foreground">{formatCurrency(entry.total)}</span>
                        </div>
                        <div className="flex justify-between pl-2">
                          <span className="text-muted-foreground">Total Sold:</span>
                          <span className="font-bold text-blue-600 dark:text-blue-400">{formatCurrency(entry.totalSold || 0)}</span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center pt-2 border-t border-border/10 mt-1">
                        <div className="flex gap-2 items-center">
                          <span className="text-[11px] text-muted-foreground">Profit / Loss:</span>
                          <span className={cn(
                            "text-xs font-black font-mono",
                            profitVal >= 0 ? "text-green-600 dark:text-green-400" : "text-destructive"
                          )}>
                            {formatCurrency(profitVal)}
                          </span>
                        </div>
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <Button variant="outline" size="sm" className="h-7 px-2 text-[10px] rounded-lg border-border/40" onClick={() => handleEdit(entry)}>
                            <Pencil className="h-3 w-3 mr-1" /> Edit
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="outline" size="sm" className="h-7 px-2 text-[10px] rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive border-border/40">
                                <Trash2 className="h-3 w-3 mr-1" /> Delete
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Ledger Entry?</AlertDialogTitle>
                                <AlertDialogDescription>This will permanently remove this entry from your accounting logs.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(entry.id)} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
