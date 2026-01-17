'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, User, UserCheck, DollarSign, ArrowRight, TrendingUp, Receipt, MoreVertical } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { customerColumns } from '@/components/dashboard/customer-columns';
import { format, parse, startOfMonth, getMonth, getYear } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Bar, BarChart, Line, LineChart, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { QuickIdCaptureDialog } from '@/components/dashboard/quick-id-capture-dialog';

const SALES_THRESHOLD = 2000000;

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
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


  const { topCustomers, totalMonthlySales, monthlyChartData, totalMonthlyTransactions } = useMemo(() => {
    if (!transactions || !customers) return { topCustomers: [], totalMonthlySales: 0, monthlyChartData: [], totalMonthlyTransactions: 0 };
    
    const customerTotals: { [customerId: string]: number } = {};
    const monthlyData: { [month: string]: { sales: number; transactions: number } } = {};

    const currentMonthKey = format(new Date(), 'yyyy-MM');

    transactions.forEach(transaction => {
      try {
        let transactionDate: Date;
        if (transaction.date.includes('.')) {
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
    try {
      if (dateStr.includes('.')) {
        const parsedDate = parse(dateStr, 'dd.MM.yyyy', new Date());
        if (!isNaN(parsedDate.getTime())) {
          return format(parsedDate, 'd MMMM yyyy');
        }
      }
      const parsedDate = new Date(dateStr);
       if (!isNaN(parsedDate.getTime())) {
          return format(parsedDate, 'd MMMM yyyy');
       }
       return dateStr;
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
           <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="lg">
                        Quick Actions
                        <MoreVertical className="ml-2 h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Menu</DropdownMenuLabel>
                    <QuickIdCaptureDialog />
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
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
                            <div>
                                <p className="font-medium">{toTitleCase(tx.customerName)}</p>
                                <p className="text-sm text-muted-foreground">{formatDate(tx.date)}</p>
                            </div>
                            <div className="text-right">
                                <p className="font-semibold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(tx.total)}</p>
                                <Link href={`/customers/${tx.customerId}`} className="text-sm text-muted-foreground hover:underline">View Customer</Link>
                            </div>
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
