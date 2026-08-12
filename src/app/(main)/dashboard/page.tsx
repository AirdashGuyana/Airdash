'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, limit, doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, User, UserCheck, DollarSign, ArrowRight, Receipt, MoreHorizontal, Printer, Trash2, Download, Eye } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

import { QuickActionsBar } from '@/components/dashboard/quick-actions-bar';
import AnalyticsCalendar from '@/components/dashboard/AnalyticsCalendar';
import { UpdateBanner } from '@/components/dashboard/UpdateBanner';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useDoc } from '@/firebase/firestore/use-doc';
import { toTitleCase, cn } from '@/lib/utils';

const PerformanceChart = dynamic(() => import('@/components/dashboard/PerformanceChart'), {
  ssr: false,
  loading: () => <Skeleton className="h-[340px] w-full" />,
});


const SALES_THRESHOLD = 2000000;

const DeleteTransactionAction = ({ transactionId, customerName }: { transactionId: string; customerName: string }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleDelete = () => {
    if (!firestore || !user) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not perform action.',
      });
      return;
    }
    const transactionDocRef = doc(firestore, 'transactions', transactionId);
    deleteDocumentNonBlocking(transactionDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Transaction',
      entityId: transactionId,
      details: `Deleted transaction for ${customerName}`,
    });

    toast({
      title: 'Transaction Deleted',
      description: `Successfully deleted transaction.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <DropdownMenuItem
          className="text-destructive"
          onSelect={(e) => e.preventDefault()}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this transaction record.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const TransactionActions = ({ transaction, customers, companyProfile }: { transaction: Transaction, customers: Customer[] | null, companyProfile: CompanyProfile | null }) => {
  const router = useRouter();
  const { toast } = useToast();

  const handleDownloadPdf = async () => {
    const { default: jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');

    if (!customers || !companyProfile) {
        toast({ variant: "destructive", title: "Error", description: "Data not ready for PDF generation." });
        return;
    }
    const customer = customers.find(c => c.id === transaction.customerId);
    if (!customer) {
        toast({ variant: "destructive", title: "Error", description: "Customer for transaction not found." });
        return;
    }

    const doc = new jsPDF();
    const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'N/A';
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
        } catch (e) {
            return dateStr;
        }
    };
    const netDwt = transaction.amountDwt > 0 ? transaction.total / transaction.amountDwt : 0;


    const page_width = doc.internal.pageSize.getWidth();
    const page_center = page_width / 2;
    let y = 15;

    // --- Header ---
    if (companyProfile.logoUrl) {
        try {
            const response = await fetch(companyProfile.logoUrl);
            const blob = await response.blob();
            const reader = new FileReader();
            await new Promise<void>((resolve, reject) => {
                reader.onload = () => resolve();
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            const imgData = reader.result as string;
            doc.addImage(imgData, 'PNG', 15, y, 25, 25);
        } catch (e) {
            console.error("Could not load company logo for PDF");
        }
    }

    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text(companyProfile.name, 45, y + 10);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text('Transaction Receipt', 45, y + 18);

    doc.setFontSize(10);
    doc.text(formatDate(transaction.date), page_width - 15, y + 10, { align: 'right' });
    doc.text(`ID: ${transaction.id}`, page_width - 15, y + 15, { align: 'right' });
    
    y += 35;

    // --- Customer & Transaction Info ---
    doc.setLineWidth(0.2);
    doc.line(15, y, page_width - 15, y);
    y += 7;
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Customer Details', 15, y);
    doc.text('Transaction Info', page_center, y);
    y += 6;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${toTitleCase(customer.name)}`, 15, y);
    doc.text(`District: ${transaction.district}`, page_center, y);
    let customerDetailsY = y + 5;
    if(customer.address) {
        const fullAddress = `${customer.address}, Guyana`;
        const addressLines = doc.splitTextToSize(fullAddress, (page_center - 20));
        doc.text(addressLines, 15, customerDetailsY);
        customerDetailsY += (addressLines.length * 4);
    }
    doc.text(`TIN: ${customer.tin || 'N/A'}`, 15, customerDetailsY);
    customerDetailsY += 5;
    doc.text(`${customer.idType}: ${customer.idNumber}`, 15, customerDetailsY);
    
    let transactionInfoY = y + 5;
    doc.text(`SD Number: ${transaction.sdNumber}`, page_center, transactionInfoY);
    
    y = Math.max(customerDetailsY, transactionInfoY) + 10;
    
    // --- Purchase Summary ---
    doc.line(15, y, page_width - 15, y);
    y += 7;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Purchase Summary', 15, y);
    y += 5;

    const summaryBody = [];
    if (transaction.wetWeight) summaryBody.push(['Wet Weight', transaction.wetWeight.toFixed(2)]);
    if (transaction.dryWeight) summaryBody.push(['Dry Weight', transaction.dryWeight.toFixed(2)]);
    if (transaction.beforeSmelt) summaryBody.push(['Before Smelt', transaction.beforeSmelt.toFixed(2)]);
    summaryBody.push(['Amount (DWT)', transaction.amountDwt.toFixed(2)]);
    summaryBody.push(['Gross DWT', formatCurrency(transaction.grossDwt)]);
    summaryBody.push(['Net DWT', formatCurrency(netDwt)]);
    if (transaction.purity) summaryBody.push(['Purity', `${transaction.purity}%`]);
    summaryBody.push(['Total', formatCurrency(transaction.total)]);

    autoTable(doc, {
        startY: y,
        body: summaryBody,
        theme: 'grid',
        styles: { fontSize: 10, cellPadding: 1.5, lineWidth: 0.1 },
        columnStyles: { 1: { halign: 'right' } },
        head: [],
        didParseCell: (data) => {
            if (Array.isArray(data.row.raw) && data.row.raw[0] === 'Total') {
                data.cell.styles.fillColor = '#000000';
                data.cell.styles.textColor = '#FBBF24';
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fontSize = 11;
            }
        },
    });

    y = (doc as any).lastAutoTable.finalY + 10;
    
    // --- Tax Calculation ---
    doc.line(15, y, page_width - 15, y);
    y += 7;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Tax Calculation', 15, y);
    y += 6;
    
    const taxItems = [
        { label: 'ER$', value: formatCurrency(transaction.er) },
        { label: 'US Rate', value: formatCurrency(transaction.usRate) },
        { label: 'G$', value: formatCurrency(transaction.g) },
        { label: 'R$ (5%)', value: formatCurrency(transaction.r) },
        { label: 'T$ (2.5%)', value: formatCurrency(transaction.t) },
    ];
    
    const taxColWidth = (page_width - 30) / 5;
    let taxStartX = 15;

    doc.setFontSize(9);
    taxItems.forEach((item) => {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100);
        doc.text(item.label, taxStartX, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0);
        doc.text(item.value, taxStartX, y + 5);
        taxStartX += taxColWidth;
    });

    y += 20;


    // --- Signatures ---
    doc.line(30, y, 90, y);
    doc.text('Managing Director', 45, y + 5);

    doc.line(page_width - 90, y, page_width - 30, y);
    doc.text('Received by', page_center + 35, y + 5);

    y = page_width > 200 ? 260 : 250; 

    // --- Footer ---
    doc.line(15, y, page_width - 15, y);
    y += 5;
    doc.setFontSize(8);
    doc.text(companyProfile.name, page_center, y, { align: 'center' });
    y += 3;
    if (companyProfile.tin) {
      doc.text(`License No.: ${companyProfile.tin}`, page_center, y, { align: 'center' });
      y+= 3;
    }
    const footerLine2 = [companyProfile.email, companyProfile.website].filter(Boolean).join(' | ');
    doc.text(footerLine2, page_center, y, { align: 'center' });
    y += 3;
    doc.text(companyProfile.phone, page_center, y, { align: 'center' });
    y += 5;
    
    // --- Color bar ---
    const bar_width = (page_width - 30) / 3;
    doc.setFillColor(220, 38, 38);
    doc.rect(15, y, bar_width, 1.5, 'F');
    doc.setFillColor(252, 211, 77);
    doc.rect(15 + bar_width, y, bar_width, 1.5, 'F');
    doc.setFillColor(22, 163, 74);
    doc.rect(15 + bar_width * 2, y, bar_width, 1.5, 'F');

    doc.save(`Receipt-${transaction.id}.pdf`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-8 w-8 p-0">
          <span className="sr-only">Open menu</span>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => router.push(`/transactions/${transaction.id}/edit`)}>
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.open(`/transactions/${transaction.id}/print`, '_blank')}>
          <Printer className="mr-2 h-4 w-4" />
          Print Receipt
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleDownloadPdf}>
          <Download className="mr-2 h-4 w-4" />
          Download PDF
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DeleteTransactionAction transactionId={transaction.id} customerName={transaction.customerName} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default function DashboardPage() {
  const firestore = useFirestore();
  const [activeTab, setActiveTab] = useState<'activity' | 'gold' | 'performance'>('activity');

  const customersQuery = useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore]);
  const transactionsQuery = useMemoFirebase(() => firestore ? collection(firestore, 'transactions') : null, [firestore]);
  
  const recentTransactionsQuery = useMemoFirebase(() => 
    firestore ? query(collection(firestore, "transactions"), orderBy("createdAt", "desc"), limit(5)) : null
  , [firestore]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);
  const { data: recentTransactions, isLoading: areRecentTransactionsLoading } = useCollection<Transaction>(recentTransactionsQuery);
  const { data: companyProfile } = useDoc<CompanyProfile>(useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]));


  const safeParseDate = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    try {
      let date: Date;
      if (dateStr.includes('.')) {
        date = parse(dateStr, 'dd.MM.yyyy', new Date());
      } else {
        date = new Date(dateStr);
      }
      return isValid(date) ? date : null;
    } catch {
      return null;
    }
  };

  const parseCustomerDate = (createdAt: any): Date | null => {
    if (!createdAt) return null;
    if (createdAt.seconds) {
      return new Date(createdAt.seconds * 1000);
    }
    if (typeof createdAt === 'string') {
      const d = new Date(createdAt);
      return isValid(d) ? d : null;
    }
    if (createdAt instanceof Date) {
      return createdAt;
    }
    return null;
  };

  const stats = useMemo(() => {
    if (!transactions || !customers) {
      return {
        dailySales: 0, dailyCount: 0, dailyDwt: 0,
        weeklySales: 0, weeklyCount: 0, weeklyDwt: 0,
        monthlySales: 0, monthlyCount: 0, monthlyDwt: 0,
        yearlyDwt: 0,
        topCustomers: [],
        chartData: { daily: [], weekly: [], monthly: [], yearly: [] },
        customersToday: 0,
        customersThisWeek: 0,
        customersThisMonth: 0,
        customersPrevMonth: 0,
        customerTrendPercentage: 0
      };
    }

    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');
    
    // Start of current week (Sunday)
    const currentSunday = new Date(today);
    currentSunday.setHours(0,0,0,0);
    currentSunday.setDate(today.getDate() - today.getDay());
    
    const currentMonthKey = format(today, 'yyyy-MM');
    const currentYearKey = format(today, 'yyyy');

    let dailySales = 0, dailyCount = 0, dailyDwt = 0;
    let weeklySales = 0, weeklyCount = 0, weeklyDwt = 0;
    let monthlySales = 0, monthlyCount = 0, monthlyDwt = 0;
    let yearlyDwt = 0;

    const customerTotals: { [customerId: string]: number } = {};

    // Customer registration timeframes
    let customersToday = 0;
    let customersThisWeek = 0;
    let customersThisMonth = 0;
    let customersPrevMonth = 0;

    const startOfToday = new Date(today);
    startOfToday.setHours(0,0,0,0);

    const startOfWeek = new Date(today);
    startOfWeek.setHours(0,0,0,0);
    startOfWeek.setDate(today.getDate() - today.getDay());

    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfPrevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const endOfPrevMonth = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999);

    customers.forEach(cust => {
      const custDate = parseCustomerDate(cust.createdAt);
      if (!custDate) return;

      if (custDate.getTime() >= startOfToday.getTime()) {
        customersToday += 1;
      }
      if (custDate.getTime() >= startOfWeek.getTime()) {
        customersThisWeek += 1;
      }
      if (custDate.getTime() >= startOfMonth.getTime()) {
        customersThisMonth += 1;
      } else if (custDate.getTime() >= startOfPrevMonth.getTime() && custDate.getTime() <= endOfPrevMonth.getTime()) {
        customersPrevMonth += 1;
      }
    });

    let customerTrendPercentage = 0;
    if (customersPrevMonth > 0) {
      customerTrendPercentage = ((customersThisMonth - customersPrevMonth) / customersPrevMonth) * 100;
    } else if (customersThisMonth > 0) {
      customerTrendPercentage = 100;
    }

    // 1. Daily Aggregation (Last 30 days)
    const dailyData: { [key: string]: { sales: number; count: number; dwt: number; date: Date } } = {};
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = format(d, 'yyyy-MM-dd');
      dailyData[key] = { sales: 0, count: 0, dwt: 0, date: d };
    }

    // 2. Weekly Aggregation (Last 12 weeks)
    const weeklyData: { [key: string]: { sales: number; count: number; dwt: number; date: Date } } = {};
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i * 7);
      d.setDate(d.getDate() - d.getDay()); // Sunday as start of week
      const key = format(d, 'yyyy-ww');
      weeklyData[key] = { sales: 0, count: 0, dwt: 0, date: d };
    }

    // 3. Monthly Aggregation (Last 12 months)
    const monthlyData: { [key: string]: { sales: number; count: number; dwt: number; date: Date } } = {};
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today);
      d.setMonth(today.getMonth() - i);
      const key = format(d, 'yyyy-MM');
      monthlyData[key] = { sales: 0, count: 0, dwt: 0, date: d };
    }

    // 4. Yearly Aggregation (Last 5 years)
    const yearlyData: { [key: string]: { sales: number; count: number; dwt: number; date: Date } } = {};
    for (let i = 4; i >= 0; i--) {
      const d = new Date(today);
      d.setFullYear(today.getFullYear() - i);
      const key = format(d, 'yyyy');
      yearlyData[key] = { sales: 0, count: 0, dwt: 0, date: d };
    }

    transactions.forEach((tx) => {
      try {
        const txDate = safeParseDate(tx.date);
        if (!txDate) return;

        const txDateStr = format(txDate, 'yyyy-MM-dd');
        const txWeekKey = format(txDate, 'yyyy-ww');
        const txMonthKey = format(txDate, 'yyyy-MM');
        const txYearKey = format(txDate, 'yyyy');

        // Add to Daily
        if (dailyData[txDateStr]) {
          dailyData[txDateStr].sales += tx.total;
          dailyData[txDateStr].count += 1;
          dailyData[txDateStr].dwt += tx.amountDwt || 0;
        }

        // Add to Weekly
        if (weeklyData[txWeekKey]) {
          weeklyData[txWeekKey].sales += tx.total;
          weeklyData[txWeekKey].count += 1;
          weeklyData[txWeekKey].dwt += tx.amountDwt || 0;
        }

        // Add to Monthly
        if (monthlyData[txMonthKey]) {
          monthlyData[txMonthKey].sales += tx.total;
          monthlyData[txMonthKey].count += 1;
          monthlyData[txMonthKey].dwt += tx.amountDwt || 0;
        }

        // Add to Yearly
        if (yearlyData[txYearKey]) {
          yearlyData[txYearKey].sales += tx.total;
          yearlyData[txYearKey].count += 1;
          yearlyData[txYearKey].dwt += tx.amountDwt || 0;
        }

        // Daily (Today)
        if (txDateStr === todayStr) {
          dailySales += tx.total;
          dailyCount += 1;
          dailyDwt += tx.amountDwt || 0;
        }

        // Weekly (This Week)
        if (txDate.getTime() >= currentSunday.getTime() && txDate.getTime() <= today.getTime()) {
          weeklySales += tx.total;
          weeklyCount += 1;
          weeklyDwt += tx.amountDwt || 0;
        }

        // Monthly (This Month)
        if (txMonthKey === currentMonthKey) {
          monthlySales += tx.total;
          monthlyCount += 1;
          monthlyDwt += tx.amountDwt || 0;
          
          // Customer monthly tracking for top performers
          customerTotals[tx.customerId] = (customerTotals[tx.customerId] || 0) + tx.total;
        }

        // Yearly
        if (txYearKey === currentYearKey) {
          yearlyDwt += tx.amountDwt || 0;
        }

      } catch (err) {
        console.error("Error processing transaction for stats:", tx.id, err);
      }
    });

    const filteredTopCustomers = customers
      .map(customer => ({
        ...customer,
        monthlyTotal: customerTotals[customer.id] || 0,
      }))
      .filter(customer => customer.monthlyTotal > SALES_THRESHOLD)
      .sort((a, b) => b.monthlyTotal - a.monthlyTotal);

    return {
      dailySales, dailyCount, dailyDwt,
      weeklySales, weeklyCount, weeklyDwt,
      monthlySales, monthlyCount, monthlyDwt,
      yearlyDwt,
      topCustomers: filteredTopCustomers,
      chartData: {
        daily: Object.values(dailyData).sort((a, b) => a.date.getTime() - b.date.getTime()).map(x => ({
          label: format(x.date, 'MMM dd'),
          sales: x.sales,
          count: x.count,
          dwt: x.dwt
        })),
        weekly: Object.values(weeklyData).sort((a, b) => a.date.getTime() - b.date.getTime()).map(x => ({
          label: `Wk ${format(x.date, 'w')}`,
          sales: x.sales,
          count: x.count,
          dwt: x.dwt
        })),
        monthly: Object.values(monthlyData).sort((a, b) => a.date.getTime() - b.date.getTime()).map(x => ({
          label: format(x.date, 'MMM yy'),
          sales: x.sales,
          count: x.count,
          dwt: x.dwt
        })),
        yearly: Object.values(yearlyData).sort((a, b) => a.date.getTime() - b.date.getTime()).map(x => ({
          label: format(x.date, 'yyyy'),
          sales: x.sales,
          count: x.count,
          dwt: x.dwt
        }))
      },
      customersToday,
      customersThisWeek,
      customersThisMonth,
      customersPrevMonth,
      customerTrendPercentage
    };
  }, [transactions, customers]);
  
  const isLoading = areCustomersLoading || areTransactionsLoading || areRecentTransactionsLoading;
  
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

  const maxTotal = useMemo(() => {
    if (!stats.topCustomers || stats.topCustomers.length === 0) return SALES_THRESHOLD;
    return Math.max(...stats.topCustomers.map(c => c.monthlyTotal), SALES_THRESHOLD);
  }, [stats.topCustomers]);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }
  
    const chartConfig = {
      totalSales: {
        label: "Sales",
        color: "hsl(var(--chart-1))",
      },
       transactions: {
        label: "Transactions",
        color: "hsl(var(--chart-2))",
      },
    };

  const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

  const getInitials = (name: string) => {
    if (!name) return '??';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div className="space-y-6">
        <UpdateBanner />
        <QuickActionsBar />
        <AnalyticsCalendar transactions={transactions || []} customers={customers} />

        {/* Segmented Controller Tab Selector on Mobile only */}
        <div className="flex lg:hidden justify-center w-full mt-2">
          <div className="inline-flex w-full p-0.5 bg-zinc-100 dark:bg-zinc-900 rounded-xl border border-border/40">
            <button
              onClick={() => setActiveTab('activity')}
              className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all text-center uppercase tracking-wider ${
                activeTab === 'activity'
                  ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100 font-extrabold'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
              }`}
            >
              Activity
            </button>
            <button
              onClick={() => setActiveTab('gold')}
              className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all text-center uppercase tracking-wider ${
                activeTab === 'gold'
                  ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100 font-extrabold'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
              }`}
            >
              Gold Intake
            </button>
            <button
              onClick={() => setActiveTab('performance')}
              className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all text-center uppercase tracking-wider ${
                activeTab === 'performance'
                  ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100 font-extrabold'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
              }`}
            >
              Performance
            </button>
          </div>
        </div>

        {/* 2-Column Stats Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
          {/* Column 1: Customer Activity */}
          <Card className={cn(
            "border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between",
            activeTab === 'activity' ? 'flex' : 'hidden lg:flex'
          )}>
            <div>
              <CardTitle className="text-xs font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-border/25 pb-3 mb-4">
                Customer Activity
              </CardTitle>
              
              {/* Hero Total Customers Stat */}
              <div className="pb-5 border-b border-border/20">
                <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Total Registered Customers</span>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-3xl font-black text-zinc-900 dark:text-zinc-50">{customers?.length || 0}</span>
                  {stats.customerTrendPercentage !== 0 && (
                    <Badge className={cn(
                      "font-black text-[10px] px-2 py-0.5 border",
                      stats.customerTrendPercentage > 0 
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" 
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                    )}>
                      {stats.customerTrendPercentage > 0 ? '↑' : '↓'} {Math.abs(stats.customerTrendPercentage).toFixed(0)}%
                    </Badge>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground mt-1.5 font-semibold">
                  {stats.customersThisMonth} new registrations this month
                  {stats.customersPrevMonth > 0 && ` vs ${stats.customersPrevMonth} last month`}
                </p>
              </div>

              {/* Registration Breakdown Lists */}
              <div className="divide-y divide-border/20 pt-1">
                {/* Registered Today */}
                <div className="py-3.5 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Registered Today</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">New signups in the last 24h</span>
                  </div>
                  <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 font-black text-xs px-2.5 py-0.5">
                    {stats.customersToday}
                  </Badge>
                </div>

                {/* Registered This Week */}
                <div className="py-3.5 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Registered This Week</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">Signups this calendar week</span>
                  </div>
                  <Badge className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 font-black text-xs px-2.5 py-0.5">
                    {stats.customersThisWeek}
                  </Badge>
                </div>

                {/* Registered This Month */}
                <div className="py-3.5 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Registered This Month</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">Total month-to-date signups</span>
                  </div>
                  <Badge className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20 font-black text-xs px-2.5 py-0.5">
                    {stats.customersThisMonth}
                  </Badge>
                </div>
              </div>
            </div>
          </Card>

          {/* Column 2: Gold Intake Volume */}
          <Card className={cn(
            "border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between",
            activeTab === 'gold' ? 'flex' : 'hidden lg:flex'
          )}>
            <div>
              <CardTitle className="text-xs font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest border-b border-border/25 pb-3 mb-2">
                Gold Intake Volume
              </CardTitle>
              <div className="divide-y divide-border/20">
                {/* Today's Gold */}
                <div className="py-4 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Today's Gold</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                      {(stats.dailyDwt * 1.55517).toFixed(2)}g / {(stats.dailyDwt * 0.05).toFixed(4)} oz
                    </span>
                  </div>
                  <div className="text-lg font-black text-amber-500">{stats.dailyDwt.toFixed(2)} dwt</div>
                </div>

                {/* Weekly Gold */}
                <div className="py-4 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Weekly Gold</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                      {(stats.weeklyDwt * 1.55517).toFixed(2)}g / {(stats.weeklyDwt * 0.05).toFixed(4)} oz
                    </span>
                  </div>
                  <div className="text-lg font-black text-amber-500">{stats.weeklyDwt.toFixed(2)} dwt</div>
                </div>

                {/* Monthly Gold */}
                <div className="py-4 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Monthly Gold</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                      {(stats.monthlyDwt * 1.55517).toFixed(2)}g / {(stats.monthlyDwt * 0.05).toFixed(4)} oz
                    </span>
                  </div>
                  <div className="text-lg font-black text-amber-500">{stats.monthlyDwt.toFixed(2)} dwt</div>
                </div>

                {/* Yearly Gold */}
                <div className="py-4 flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Yearly Gold</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
                      {(stats.yearlyDwt * 1.55517).toFixed(2)}g / {(stats.yearlyDwt * 0.05).toFixed(4)} oz
                    </span>
                  </div>
                  <div className="text-lg font-black text-amber-500">{stats.yearlyDwt.toFixed(2)} dwt</div>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className={activeTab === 'performance' ? 'block' : 'hidden lg:block'}>
          <PerformanceChart data={stats.chartData} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Recent Transactions Panel */}
            <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between">
                <div>
                    <CardHeader className="p-0 pb-4 border-b border-border/20">
                        <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Recent Transactions</CardTitle>
                        <CardDescription className="text-xs mt-0.5">The last 5 transaction records logged.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 pt-4 space-y-3">
                        {recentTransactions?.map(tx => (
                            <div key={tx.id} className="flex items-center gap-4 py-2.5 border-b border-border/10 last:border-b-0 last:pb-0">
                                <div className="h-9 w-9 rounded-full bg-gradient-to-br from-zinc-150 to-zinc-250 dark:from-zinc-800 dark:to-zinc-900 border border-border/20 flex items-center justify-center font-bold text-xs shrink-0 select-none text-zinc-700 dark:text-zinc-300 shadow-sm">
                                    {getInitials(tx.customerName)}
                                </div>
                                <div className="flex-1 min-w-0 pr-2">
                                    <p className="text-xs font-black text-zinc-900 dark:text-zinc-50 truncate">{toTitleCase(tx.customerName)}</p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5">{formatDate(tx.date)}</p>
                                </div>
                                <div className="text-right flex items-center gap-3 shrink-0">
                                    <div>
                                        <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">{formatCurrency(tx.total)}</p>
                                        <p className="text-[9px] text-amber-500 font-bold">{(tx.amountDwt || 0).toFixed(2)} dwt</p>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <Button asChild size="icon" variant="ghost" className="h-7 w-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-850">
                                            <Link href={`/customers/${tx.customerId}`}>
                                                <Eye className="h-3.5 w-3.5" />
                                            </Link>
                                        </Button>
                                        <TransactionActions transaction={tx} customers={customers} companyProfile={companyProfile} />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </div>
                <Button asChild variant="outline" className="w-full mt-6 rounded-xl border-border/40 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs font-bold">
                    <Link href="/transactions">
                        View All Transactions <ArrowRight className="ml-2 h-3.5 w-3.5" />
                    </Link>
                </Button>
            </Card>

            {/* Top Customers (Exceeding Threshold) Panel */}
            <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between">
                <div>
                    <CardHeader className="p-0 pb-4 border-b border-border/20">
                        <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Top Customers This Month</CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                            Customers exceeding the monthly threshold of {formatCurrency(SALES_THRESHOLD)}.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 pt-4 space-y-3">
                        {stats.topCustomers.length > 0 ? (
                            stats.topCustomers.map(customer => {
                                const percentage = Math.min((customer.monthlyTotal / maxTotal) * 100, 100);
                                return (
                                    <div key={customer.id} className="flex items-center gap-4 py-2.5 border-b border-border/10 last:border-b-0 last:pb-0">
                                        <div className="h-9 w-9 rounded-full bg-gradient-to-br from-zinc-150 to-zinc-250 dark:from-zinc-800 dark:to-zinc-900 border border-border/20 flex items-center justify-center font-bold text-xs shrink-0 select-none text-zinc-700 dark:text-zinc-300 shadow-sm">
                                            {getInitials(customer.name)}
                                        </div>
                                        <div className="flex-1 min-w-0 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <p className="text-xs font-black text-zinc-900 dark:text-zinc-50 truncate">{customer.name}</p>
                                                <span className="text-xs font-black text-zinc-900 dark:text-zinc-50">{formatCurrency(customer.monthlyTotal)}</span>
                                            </div>
                                            {/* Progress Bar indicating relative contribution */}
                                            <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
                                                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${percentage}%` }} />
                                            </div>
                                        </div>
                                        <Button asChild size="icon" variant="ghost" className="h-7 w-7 rounded-lg shrink-0 hover:bg-zinc-100 dark:hover:bg-zinc-850">
                                            <Link href={`/customers/${customer.id}`}>
                                                <Eye className="h-3.5 w-3.5" />
                                            </Link>
                                        </Button>
                                    </div>
                                );
                            })
                        ) : (
                          <div className="py-8 text-center rounded-xl bg-zinc-100/50 dark:bg-zinc-900/30 border border-dashed border-border/40 flex items-center justify-center">
                            <p className="text-xs text-zinc-400 dark:text-zinc-500 font-bold">No customers exceeded threshold this month</p>
                          </div>
                        )}
                    </CardContent>
                </div>
            </Card>
        </div>
    </div>
  );
}