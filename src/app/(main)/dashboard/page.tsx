
'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, User, UserCheck, DollarSign, ArrowRight } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { customerColumns } from '@/components/dashboard/customer-columns';
import { format, parse } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

const SALES_THRESHOLD = 2000000;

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


  const { topCustomers, totalMonthlySales } = useMemo(() => {
    if (!transactions || !customers) return { topCustomers: [], totalMonthlySales: 0 };
    
    const customerTotals: { [customerId: string]: number } = {};
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    let monthlySales = 0;

    transactions.forEach(transaction => {
      try {
        let transactionDate: Date;
        // Handle dd.MM.yyyy and other formats
        if (transaction.date.includes('.')) {
          transactionDate = parse(transaction.date, 'dd.MM.yyyy', new Date());
        } else {
          transactionDate = new Date(transaction.date);
        }

        if (!isNaN(transactionDate.getTime()) && transactionDate.getMonth() === currentMonth && transactionDate.getFullYear() === currentYear) {
          monthlySales += transaction.total;
          if (customerTotals[transaction.customerId]) {
            customerTotals[transaction.customerId] += transaction.total;
          } else {
            customerTotals[transaction.customerId] = transaction.total;
          }
        }
      } catch (e) {
        console.error("Could not parse date:", transaction.date, e);
      }
    });

    const filteredTopCustomers = customers
      .map(customer => ({
        ...customer,
        monthlyTotal: customerTotals[customer.id] || 0,
      }))
      .filter(customer => (customerTotals[customer.id] || 0) > SALES_THRESHOLD)
      .sort((a, b) => (customerTotals[b.id] || 0) - (customerTotals[a.id] || 0));

    return { topCustomers: filteredTopCustomers, totalMonthlySales: monthlySales };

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
      // Fallback for other formats or invalid dates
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

  return (
    <div className="space-y-6">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Dashboard</h1>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                                <p className="font-medium">{tx.customerName}</p>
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
