

'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, limit, doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, User, UserCheck, DollarSign, ArrowRight, TrendingUp, Receipt, MoreHorizontal, Printer, Trash2, Download } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { customerColumns } from '@/components/dashboard/customer-columns';
import { format, parse, startOfMonth, getMonth, getYear, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Bar, BarChart, Line, LineChart, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { QuickActionsBar } from '@/components/dashboard/quick-actions-bar';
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
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';


const SALES_THRESHOLD = 2000000;

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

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
        <div className="relative flex w-full cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </div>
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
        const addressLines = doc.splitTextToSize(customer.address, (page_center - 20));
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
      doc.text(`TIN: ${companyProfile.tin}`, page_center, y, { align: 'center' });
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

  const customersQuery = useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore]);
  const transactionsQuery = useMemoFirebase(() => firestore ? collection(firestore, 'transactions') : null, [firestore]);
  
  const recentTransactionsQuery = useMemoFirebase(() => 
    firestore ? query(collection(firestore, "transactions"), orderBy("createdAt", "desc"), limit(5)) : null
  , [firestore]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);
  const { data: recentTransactions, isLoading: areRecentTransactionsLoading } = useCollection<Transaction>(recentTransactionsQuery);
  const { data: companyProfile } = useDoc<CompanyProfile>(useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]));


  const { topCustomers, totalMonthlySales, monthlyChartData, totalMonthlyTransactions } = useMemo(() => {
    if (!transactions || !customers) return { topCustomers: [], totalMonthlySales: 0, monthlyChartData: [], totalMonthlyTransactions: 0 };
    
    const customerTotals: { [customerId: string]: number } = {};
    const monthlyData: { [month: string]: { sales: number; transactions: number } } = {};

    const currentMonthKey = format(new Date(), 'yyyy-MM');

    transactions.forEach(transaction => {
      try {
        let transactionDate: Date;
        if (/^\d{2}\.\d{2}\.\d{4}$/.test(transaction.date)) {
            transactionDate = parse(transaction.date, 'dd.MM.yyyy', new Date());
        } else {
            transactionDate = new Date(transaction.date);
        }

        if (isNaN(transactionDate.getTime())) return;

        const monthKey = format(transactionDate, 'yyyy-MM');
        
        // Initialize if first time seeing this month
        if (!monthlyData[monthKey]) {
          monthlyData[monthKey] = { sales: 0, transactions: 0 };
        }

        // Aggregate data
        monthlyData[monthKey].sales += transaction.total;
        monthlyData[monthKey].transactions += 1;

        // For top customers of the current month
        if (monthKey === currentMonthKey) {
          customerTotals[transaction.customerId] = (customerTotals[transaction.customerId] || 0) + transaction.total;
        }

      } catch (e) {
        console.error("Could not parse date:", transaction.date, e);
      }
    });

    const sortedMonths = Object.keys(monthlyData).sort();
    const formattedChartData = sortedMonths.map(month => ({
      month: format(parse(month, 'yyyy-MM', new Date()), 'MMM yy'),
      totalSales: monthlyData[month].sales,
      transactions: monthlyData[month].transactions,
    })).slice(-6); // Get last 6 months

    const filteredTopCustomers = customers
      .map(customer => ({
        ...customer,
        monthlyTotal: customerTotals[customer.id] || 0,
      }))
      .filter(customer => (customerTotals[customer.id] || 0) > SALES_THRESHOLD)
      .sort((a, b) => (customerTotals[b.id] || 0) - (customerTotals[a.id] || 0));

    return { 
        topCustomers: filteredTopCustomers, 
        totalMonthlySales: monthlyData[currentMonthKey]?.sales || 0,
        monthlyChartData: formattedChartData,
        totalMonthlyTransactions: monthlyData[currentMonthKey]?.transactions || 0,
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

  return (
    <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Dashboard</h1>
        </div>

        <QuickActionsBar />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
             <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Monthly Sales</CardTitle>
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">
                        {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(totalMonthlySales)}
                    </div>
                    <p className="text-xs text-muted-foreground">Total sales for the current month</p>
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Monthly Transactions</CardTitle>
                    <Receipt className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{totalMonthlyTransactions}</div>
                     <p className="text-xs text-muted-foreground">Total transactions this month</p>
                </CardContent>
            </Card>
             <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
                    <User className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{customers?.length || 0}</div>
                     <p className="text-xs text-muted-foreground">Total customers in the system</p>
                </CardContent>
            </Card>
             <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Top Performers This Month</CardTitle>
                    <UserCheck className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{topCustomers.length}</div>
                     <p className="text-xs text-muted-foreground">Customers exceeding sales threshold</p>
                </CardContent>
            </Card>
        </div>

       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Sales</CardTitle>
              <CardDescription>Total sales over the last 6 months.</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-[250px] w-full">
                <BarChart data={monthlyChartData} accessibilityLayer>
                   <CartesianGrid vertical={false} />
                   <XAxis dataKey="month" tickLine={false} tickMargin={10} axisLine={false} />
                   <YAxis tickFormatter={(value) => `$${value / 1000}k`} />
                  <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                  <Bar dataKey="totalSales" fill="var(--color-totalSales)" radius={4} />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Transaction Volume</CardTitle>
              <CardDescription>Number of transactions over the last 6 months.</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-[250px] w-full">
                <LineChart data={monthlyChartData} accessibilityLayer>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="month" tickLine={false} tickMargin={10} axisLine={false} />
                  <YAxis />
                  <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                  <Line type="monotone" dataKey="transactions" stroke="var(--color-transactions)" strokeWidth={2} dot={true} />
                </LineChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
                <CardHeader>
                    <CardTitle>Recent Transactions</CardTitle>
                    <CardDescription>The last 5 transactions recorded.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {recentTransactions?.map(tx => (
                        <div key={tx.id} className="flex items-center justify-between">
                            <div className="flex-1">
                                <p className="font-medium">{toTitleCase(tx.customerName)}</p>
                                <p className="text-sm text-muted-foreground">{formatDate(tx.date)}</p>
                            </div>
                            <div className="text-right mr-2">
                                <p className="font-semibold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(tx.total)}</p>
                                <Link href={`/customers/${tx.customerId}`} className="text-sm text-muted-foreground hover:underline">View Customer</Link>
                            </div>
                            <TransactionActions transaction={tx} customers={customers} companyProfile={companyProfile} />
                        </div>
                    ))}
                     <Button asChild variant="outline" className="w-full mt-4">
                        <Link href="/transactions">
                            View All Transactions <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Top Customers This Month</CardTitle>
                    <CardDescription>
                        Customers with sales over {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(SALES_THRESHOLD)}.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <DataTable
                        columns={customerColumns}
                        data={topCustomers}
                        filterColumn="name"
                        filterPlaceholder="Filter by name..."
                    />
                </CardContent>
            </Card>
        </div>
    </div>
  );
}
