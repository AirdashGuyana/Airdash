
'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, User, UserCheck } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { customerColumns } from '@/components/dashboard/customer-columns';
import { startOfMonth, endOfMonth, parse } from 'date-fns';

const SALES_THRESHOLD = 2000000;

export default function DashboardPage() {
  const firestore = useFirestore();

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(
    useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore])
  );

  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(
    useMemoFirebase(() => firestore ? collection(firestore, 'transactions') : null, [firestore])
  );

  const topCustomers = useMemo(() => {
    if (!transactions || !customers) return [];
    
    const customerTotals: { [customerId: string]: number } = {};
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    transactions.forEach(transaction => {
      try {
        // Handle both 'dd.MM.yyyy' and older 'Month d, yyyy' formats
        let transactionDate: Date;
        if (transaction.date.includes('.')) {
          transactionDate = parse(transaction.date, 'dd.MM.yyyy', new Date());
        } else {
          transactionDate = new Date(transaction.date);
        }

        if (transactionDate.getMonth() === currentMonth && transactionDate.getFullYear() === currentYear) {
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

    return customers
      .map(customer => ({
        ...customer,
        monthlyTotal: customerTotals[customer.id] || 0,
      }))
      .filter(customer => (customerTotals[customer.id] || 0) > SALES_THRESHOLD)
      .sort((a, b) => (customerTotals[b.id] || 0) - (customerTotals[a.id] || 0));

  }, [transactions, customers]);
  
  const totalMonthlySales = useMemo(() => {
    if (!transactions) return 0;
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    return transactions.reduce((acc, t) => {
        try {
            let transactionDate: Date;
            if (t.date.includes('.')) {
              transactionDate = parse(t.date, 'dd.MM.yyyy', new Date());
            } else {
              transactionDate = new Date(t.date);
            }

            if (transactionDate.getMonth() === currentMonth && transactionDate.getFullYear() === currentYear) {
                return acc + t.total;
            }
        } catch (e) {
            console.error("Could not parse date for total sales:", t.date, e);
        }
        return acc;
    }, 0)
  }, [transactions]);


  const isLoading = areCustomersLoading || areTransactionsLoading;

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
             <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Monthly Sales</CardTitle>
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        className="h-4 w-4 text-muted-foreground"
                    >
                        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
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
                    <CardTitle className="text-sm font-medium">Top Performers</CardTitle>
                    <UserCheck className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">{topCustomers.length}</div>
                     <p className="text-xs text-muted-foreground">Customers exceeding the monthly sales threshold</p>
                </CardContent>
            </Card>
        </div>

        <Card>
            <CardHeader>
                <CardTitle>Top Customers This Month</CardTitle>
                <CardDescription>
                    List of customers with total sales over {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(SALES_THRESHOLD)} for the current month.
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
  );
}
