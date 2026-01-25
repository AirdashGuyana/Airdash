
'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction, User as AppUser, BillingSettings } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, Users, Receipt, File, UserSquare, Wallet } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';

const formatCurrencyGYD = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'GYD',
        maximumFractionDigits: 2,
    }).format(amount);
};

export default function BillingPage() {
    const firestore = useFirestore();

    // Data Fetching
    const { data: customers, isLoading: customersLoading } = useCollection<Customer>(
        useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore])
    );
    const { data: transactions, isLoading: transactionsLoading } = useCollection<Transaction>(
        useMemoFirebase(() => firestore ? collection(firestore, 'transactions') : null, [firestore])
    );
    const { data: users, isLoading: usersLoading } = useCollection<AppUser>(
        useMemoFirebase(() => firestore ? collection(firestore, 'users') : null, [firestore])
    );
    
    const settingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'billing_settings', 'main') : null, [firestore]);
    const { data: billingSettings, isLoading: settingsLoading } = useDoc<BillingSettings>(settingsRef);


    // Calculation Logic
    const { usage, costs, totalCost, currentRates } = useMemo(() => {
        const rates = {
            perCustomerRate: billingSettings?.perCustomerRate ?? 1,
            perTransactionRate: billingSettings?.perTransactionRate ?? 0.5,
            perFileRate: billingSettings?.perFileRate ?? 5,
            perUserRate: billingSettings?.perUserRate ?? 250,
        };
        
        const totalCustomers = customers?.length ?? 0;
        const totalTransactions = transactions?.length ?? 0;
        const totalUsers = users?.length ?? 0;
        
        let totalFiles = 0;
        customers?.forEach(c => {
            if (c.idImageUrlFront) totalFiles++;
            if (c.idImageUrlBack) totalFiles++;
            totalFiles += c.documents?.length ?? 0;
        });
        transactions?.forEach(t => {
            if (t.receiptUrl) totalFiles++;
        });

        const usage = { totalCustomers, totalTransactions, totalUsers, totalFiles };

        const customerCost = totalCustomers * rates.perCustomerRate;
        const transactionCost = totalTransactions * rates.perTransactionRate;
        const userCost = totalUsers * rates.perUserRate;
        const fileCost = totalFiles * rates.perFileRate;
        
        const costs = { customerCost, transactionCost, userCost, fileCost };
        const totalCost = customerCost + transactionCost + userCost + fileCost;

        return { usage, costs, totalCost, currentRates: rates };
    }, [customers, transactions, users, billingSettings]);

    const isLoading = customersLoading || transactionsLoading || usersLoading || settingsLoading;

    return (
        <div className="space-y-6">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Billing & Usage</h1>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Customers</CardTitle><Users className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalCustomers}</div>}</CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Transactions</CardTitle><Receipt className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalTransactions}</div>}</CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Stored Files</CardTitle><File className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalFiles}</div>}</CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">User Accounts</CardTitle><UserSquare className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalUsers}</div>}</CardContent>
                </Card>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Wallet /> Estimated Monthly Cost</CardTitle>
                    <CardDescription>This is an estimate based on current usage and the service provider's rates.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {isLoading ? <Skeleton className="h-64 w-full" /> : (
                        <>
                            <div className="p-4 border rounded-lg space-y-2">
                                <div className="flex justify-between items-center text-sm">
                                    <p className="text-muted-foreground">Customer Cost</p>
                                    <p className="font-medium">{formatCurrencyGYD(costs.customerCost)}</p>
                                </div>
                                <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalCustomers} customers @ ${formatCurrencyGYD(currentRates.perCustomerRate)} each)`}</p>
                                <Separator />
                                <div className="flex justify-between items-center text-sm">
                                    <p className="text-muted-foreground">Transaction Cost</p>
                                    <p className="font-medium">{formatCurrencyGYD(costs.transactionCost)}</p>
                                </div>
                                <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalTransactions} transactions @ ${formatCurrencyGYD(currentRates.perTransactionRate)} each)`}</p>
                                <Separator />
                                <div className="flex justify-between items-center text-sm">
                                    <p className="text-muted-foreground">File Storage Cost</p>
                                    <p className="font-medium">{formatCurrencyGYD(costs.fileCost)}</p>
                                </div>
                                <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalFiles} files @ ${formatCurrencyGYD(currentRates.perFileRate)} each)`}</p>
                                <Separator />
                                <div className="flex justify-between items-center text-sm">
                                    <p className="text-muted-foreground">User Account Cost</p>
                                    <p className="font-medium">{formatCurrencyGYD(costs.userCost)}</p>
                                </div>
                                <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalUsers} users @ ${formatCurrencyGYD(currentRates.perUserRate)} each)`}</p>
                            </div>
                            
                            <CardFooter className="p-4 mt-4 bg-secondary rounded-lg">
                                <div className="w-full flex justify-between items-center">
                                    <p className="text-lg font-bold">Total Estimated Cost</p>
                                    <p className="text-2xl font-bold text-primary">{formatCurrencyGYD(totalCost)}</p>
                                </div>
                            </CardFooter>
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
