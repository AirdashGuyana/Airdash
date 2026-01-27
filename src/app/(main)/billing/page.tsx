
'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc, updateDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction, User as AppUser, BillingSettings, BillingHistory } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, Users, Receipt, File, UserSquare, Wallet, Banknote, History, FilePlus, AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { logActivity } from '@/lib/activity-log';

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
    const [isGenerating, setIsGenerating] = useState(false);
    const [isPaying, setIsPaying] = useState<string | null>(null);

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
    
    const billingHistoryQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'billing_history'), orderBy('month', 'desc')) : null, [firestore]);
    const { data: billingHistory, isLoading: historyLoading } = useCollection<BillingHistory>(billingHistoryQuery);

    // Calculation Logic
    const { usage, currentEstimate, totalAmountDue, isBillGeneratedForCurrentMonth } = useMemo(() => {
        const rates = {
            perCustomerRate: billingSettings?.perCustomerRate ?? 1,
            perTransactionRate: billingSettings?.perTransactionRate ?? 0.5,
            perFileRate: billingSettings?.perFileRate ?? 5,
            perUserRate: billingSettings?.perUserRate ?? 500, // Corrected rate as per user feedback
        };
        
        // Calculate current total usage
        const totalCustomers = customers?.length ?? 0;
        const totalTransactions = transactions?.length ?? 0;
        const totalUsers = users?.length ?? 0;
        
        let totalFiles = 0;
        customers?.forEach(c => {
            if (c.idImageUrlFront) totalFiles++;
            if (c.idImageUrlBack) totalFiles++;
            totalFiles += c.documents?.length ?? 0;
        });

        const currentUsage = { totalCustomers, totalTransactions, totalUsers, totalFiles };

        // Find the last bill's usage stats to calculate the delta for one-time costs
        const lastBill = billingHistory?.[0]; // History is sorted desc by month
        const lastUsage = lastBill?.usage ?? {
            totalCustomers: 0,
            totalTransactions: 0,
            totalUsers: 0,
            totalFiles: 0,
        };
        
        // --- Corrected Calculation Logic ---
        // 1. User cost is recurring, based on total users this month.
        const userCost = currentUsage.totalUsers * rates.perUserRate;

        // 2. Other costs are usage-based, calculated on the delta (new items only).
        const deltaCustomers = Math.max(0, currentUsage.totalCustomers - lastUsage.totalCustomers);
        const deltaTransactions = Math.max(0, currentUsage.totalTransactions - lastUsage.totalTransactions);
        const deltaFiles = Math.max(0, currentUsage.totalFiles - lastUsage.totalFiles);
        
        const customerCost = deltaCustomers * rates.perCustomerRate;
        const transactionCost = deltaTransactions * rates.perTransactionRate;
        const fileCost = deltaFiles * rates.perFileRate;
        
        const estimatedCostForPeriod = userCost + customerCost + transactionCost + fileCost;

        const currentMonthKey = format(new Date(), 'yyyy-MM');
        const isBillGenerated = billingHistory?.some(h => h.month === currentMonthKey) ?? false;
        
        const outstandingAmount = billingHistory
            ?.filter(h => h.status === 'unpaid')
            .reduce((acc, h) => acc + h.amount, 0) ?? 0;

        return { 
            usage: currentUsage, 
            currentEstimate: estimatedCostForPeriod, 
            totalAmountDue: outstandingAmount, 
            isBillGeneratedForCurrentMonth: isBillGenerated 
        };
    }, [customers, transactions, users, billingSettings, billingHistory]);

    const handleGenerateBill = async () => {
        if (!firestore || !user || !usage) return;

        setIsGenerating(true);
        const currentMonthKey = format(new Date(), 'yyyy-MM');
        const billId = currentMonthKey; // Use month as ID for idempotency

        const newBill: BillingHistory = {
            id: billId,
            month: currentMonthKey,
            amount: currentEstimate,
            status: 'unpaid',
            createdAt: serverTimestamp(),
            usage, // Store the CUMULATIVE usage totals at the time of billing for the next delta calculation
        };

        try {
            await setDoc(doc(firestore, 'billing_history', billId), newBill);
            
            logActivity({
              firestore,
              user,
              action: 'create',
              entityType: 'Billing',
              entityId: billId,
              details: `Generated bill for ${currentMonthKey} totaling ${formatCurrencyGYD(currentEstimate)}`
            });

            toast({ title: "Bill Generated", description: `An invoice for ${currentMonthKey} has been created.`});
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not generate the bill.' });
        } finally {
            setIsGenerating(false);
        }
    };
    
    const handlePayBill = async (historyId: string, amount: number) => {
        if (!firestore || !user) return;
        setIsPaying(historyId);

        try {
            await updateDoc(doc(firestore, 'billing_history', historyId), {
                status: 'paid',
                paidAt: serverTimestamp()
            });

             logActivity({
              firestore,
              user,
              action: 'update',
              entityType: 'Billing',
              entityId: historyId,
              details: `Marked bill for ${historyId} as paid (${formatCurrencyGYD(amount)})`
            });
            
            toast({ title: "Payment Recorded", description: "The bill has been marked as paid."});
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not update payment status.' });
        } finally {
            setIsPaying(null);
        }
    }


    const isLoading = customersLoading || transactionsLoading || usersLoading || settingsLoading || historyLoading;

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Billing & Usage</h1>
                  <p className="text-muted-foreground">Monitor service usage and manage monthly billing.</p>
              </div>
               <Button onClick={handleGenerateBill} disabled={isGenerating || isBillGeneratedForCurrentMonth} size="lg">
                    {isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FilePlus className="mr-2 h-4 w-4" />}
                    {isBillGeneratedForCurrentMonth ? 'Bill Already Generated' : 'Generate Bill for Current Month'}
                </Button>
            </div>
            
             <div className="grid gap-6 md:grid-cols-2">
                <Card className="bg-primary/5 border-primary/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Banknote />Total Amount Due</CardTitle>
                        <CardDescription>This is the sum of all unpaid bills from previous months.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-12 w-1/2" /> : (
                            <p className="text-4xl font-bold text-primary">{formatCurrencyGYD(totalAmountDue)}</p>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Wallet />Current Month's Estimate</CardTitle>
                        <CardDescription>Estimated cost for new usage since the last bill was generated.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-12 w-1/2" /> : (
                            <p className="text-4xl font-bold">{formatCurrencyGYD(currentEstimate)}</p>
                        )}
                    </CardContent>
                </Card>
            </div>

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
                    <CardTitle className="flex items-center gap-2"><History /> Billing History</CardTitle>
                    <CardDescription>A record of all generated monthly bills.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {isLoading ? <Skeleton className="h-64 w-full" /> : (
                        billingHistory && billingHistory.length > 0 ? (
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {billingHistory.map(item => (
                                    <Card key={item.id} className={item.status === 'paid' ? 'bg-secondary/50' : 'border-primary/30'}>
                                        <CardHeader>
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <CardTitle>{format(new Date(item.month), 'MMMM yyyy')}</CardTitle>
                                                    <CardDescription>
                                                        Generated on {item.createdAt ? format(item.createdAt.toDate(), 'd MMMM yyyy') : '...'}
                                                    </CardDescription>
                                                </div>
                                                <Badge variant={item.status === 'paid' ? 'secondary' : 'default'}>{item.status}</Badge>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-2">
                                            <p className="text-2xl font-bold">{formatCurrencyGYD(item.amount)}</p>
                                            <Separator />
                                            <div className="text-xs text-muted-foreground space-y-1 pt-2">
                                                <p>Total Customers at time of billing: {item.usage.totalCustomers}</p>
                                                <p>Total Transactions at time of billing: {item.usage.totalTransactions}</p>
                                                <p>Total Files at time of billing: {item.usage.totalFiles}</p>
                                                <p>Total Users at time of billing: {item.usage.totalUsers}</p>
                                            </div>
                                        </CardContent>
                                        {item.status === 'unpaid' && (
                                            <CardFooter>
                                                <Button onClick={() => handlePayBill(item.id, item.amount)} disabled={isPaying === item.id} className="w-full">
                                                    {isPaying === item.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Banknote className="mr-2 h-4 w-4" />}
                                                    Pay Now
                                                </Button>
                                            </CardFooter>
                                        )}
                                    </Card>
                                ))}
                           </div>
                        ) : (
                            <div className="text-center py-10 border-2 border-dashed rounded-lg">
                                <History className="mx-auto h-12 w-12 text-muted-foreground" />
                                <h3 className="mt-4 text-lg font-medium">No Billing History</h3>
                                <p className="mt-1 text-sm text-muted-foreground">Generate the bill for the current month to get started.</p>
                            </div>
                        )
                    )}
                </CardContent>
            </Card>
        </div>
    );

    

    