
'use client';

import { useMemo, useState, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction, User as AppUser, BillingSettings } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Users, Receipt, File, UserSquare, Save, Wallet } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';

const billingRatesSchema = z.object({
  perCustomerRate: z.coerce.number().min(0).default(1),
  perTransactionRate: z.coerce.number().min(0).default(0.5),
  perFileRate: z.coerce.number().min(0).default(5),
  perUserRate: z.coerce.number().min(0).default(250),
});

type BillingRatesFormData = z.infer<typeof billingRatesSchema>;

const formatCurrencyGYD = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'GYD',
        maximumFractionDigits: 2,
    }).format(amount);
};

export default function BillingPage() {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();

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

    // Form setup
    const [isSubmitting, setIsSubmitting] = useState(false);
    const form = useForm<BillingRatesFormData>({
        resolver: zodResolver(billingRatesSchema),
        defaultValues: {
            perCustomerRate: 1,
            perTransactionRate: 0.5,
            perFileRate: 5,
            perUserRate: 250,
        },
    });

    useEffect(() => {
        if (billingSettings) {
            form.reset({
                perCustomerRate: billingSettings.perCustomerRate ?? 1,
                perTransactionRate: billingSettings.perTransactionRate ?? 0.5,
                perFileRate: billingSettings.perFileRate ?? 5,
                perUserRate: billingSettings.perUserRate ?? 250,
            });
        }
    }, [billingSettings, form]);

    async function onRatesSubmit(values: BillingRatesFormData) {
        if (!settingsRef) return;
        setIsSubmitting(true);
        try {
            await setDoc(settingsRef, { id: 'main', ...values }, { merge: true });
            logActivity({
                firestore,
                user,
                action: 'update',
                entityType: 'User', // A bit of a hack, but there's no 'Settings' type
                entityId: 'billing_settings',
                details: 'Updated billing rates.'
            });
            toast({ title: "Rates Updated", description: "Billing rates have been saved." });
        } catch (error) {
            toast({ variant: 'destructive', title: "Update Failed", description: "Could not save billing rates." });
        } finally {
            setIsSubmitting(false);
        }
    }

    // Calculation Logic
    const { usage, costs, totalCost } = useMemo(() => {
        const rates = form.getValues();
        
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

        const customerCost = totalCustomers * (rates.perCustomerRate ?? 0);
        const transactionCost = totalTransactions * (rates.perTransactionRate ?? 0);
        const userCost = totalUsers * (rates.perUserRate ?? 0);
        const fileCost = totalFiles * (rates.perFileRate ?? 0);
        
        const costs = { customerCost, transactionCost, userCost, fileCost };
        const totalCost = customerCost + transactionCost + userCost + fileCost;

        return { usage, costs, totalCost };
    }, [customers, transactions, users, form.watch()]); // Rerun on data change or rate change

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
            
            <div className="grid gap-6 lg:grid-cols-5">
                <Card className="lg:col-span-2">
                     <Form {...form}>
                        <form onSubmit={form.handleSubmit(onRatesSubmit)}>
                            <CardHeader>
                                <CardTitle>Billing Rates</CardTitle>
                                <CardDescription>Set the cost for each billable item. Costs are in GYD.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <FormField control={form.control} name="perCustomerRate" render={({ field }) => (<FormItem><FormLabel>Cost per Customer</FormLabel><FormControl><Input type="number" step="0.1" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="perTransactionRate" render={({ field }) => (<FormItem><FormLabel>Cost per Transaction</FormLabel><FormControl><Input type="number" step="0.1" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="perFileRate" render={({ field }) => (<FormItem><FormLabel>Cost per Stored File</FormLabel><FormControl><Input type="number" step="0.1" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="perUserRate" render={({ field }) => (<FormItem><FormLabel>Cost per User Account</FormLabel><FormControl><Input type="number" step="0.1" {...field} /></FormControl><FormMessage /></FormItem>)} />
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <Loader2 className="mr-2 animate-spin" /> : <Save className="mr-2" />}Save Rates</Button>
                            </CardFooter>
                        </form>
                    </Form>
                </Card>
                <Card className="lg:col-span-3">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Wallet /> Estimated Monthly Cost</CardTitle>
                        <CardDescription>This is an estimate based on current usage and saved rates.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {isLoading ? <Skeleton className="h-64 w-full" /> : (
                            <>
                                <div className="p-4 border rounded-lg space-y-2">
                                    <div className="flex justify-between items-center text-sm">
                                        <p className="text-muted-foreground">Customer Cost</p>
                                        <p className="font-medium">{formatCurrencyGYD(costs.customerCost)}</p>
                                    </div>
                                    <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalCustomers} customers @ ${formatCurrencyGYD(form.getValues('perCustomerRate'))} each)`}</p>
                                    <Separator />
                                     <div className="flex justify-between items-center text-sm">
                                        <p className="text-muted-foreground">Transaction Cost</p>
                                        <p className="font-medium">{formatCurrencyGYD(costs.transactionCost)}</p>
                                    </div>
                                    <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalTransactions} transactions @ ${formatCurrencyGYD(form.getValues('perTransactionRate'))} each)`}</p>
                                    <Separator />
                                     <div className="flex justify-between items-center text-sm">
                                        <p className="text-muted-foreground">File Storage Cost</p>
                                        <p className="font-medium">{formatCurrencyGYD(costs.fileCost)}</p>
                                    </div>
                                     <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalFiles} files @ ${formatCurrencyGYD(form.getValues('perFileRate'))} each)`}</p>
                                    <Separator />
                                     <div className="flex justify-between items-center text-sm">
                                        <p className="text-muted-foreground">User Account Cost</p>
                                        <p className="font-medium">{formatCurrencyGYD(costs.userCost)}</p>
                                    </div>
                                     <p className="text-xs text-muted-foreground ml-1">{`(${usage.totalUsers} users @ ${formatCurrencyGYD(form.getValues('perUserRate'))} each)`}</p>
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
        </div>
    );
}
