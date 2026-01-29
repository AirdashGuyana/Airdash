
'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc, updateDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction, User as AppUser, BillingSettings, BillingHistory, CompanyProfile, LandingPageSettings } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, UserSquare, Wallet, Banknote, History, FilePlus, File, Database, DatabaseZap, Server } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format, differenceInCalendarMonths } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { logActivity } from '@/lib/activity-log';
import Image from 'next/image';

const formatCurrencyGYD = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'GYD',
        maximumFractionDigits: 2,
    }).format(amount);
};

const BILLING_THRESHOLD = 50000;
const HOSTING_FEE_MONTHLY = 7000;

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
    
    const billingHistoryQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'billing_history'), orderBy('createdAt', 'desc')) : null, [firestore]);
    const { data: billingHistory, isLoading: historyLoading } = useCollection<BillingHistory>(billingHistoryQuery);

    const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, 'company_profile', 'main') : null, [firestore]);
    const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    const landingPageSettingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'landing_page_settings', 'main') : null, [firestore]);
    const { data: landingPageSettings, isLoading: areSettingsLoading } = useDoc<LandingPageSettings>(landingPageSettingsRef);

    // Calculation Logic
    const { usage, accumulatedCharges, totalAmountDue, isThresholdReached } = useMemo(() => {
        const rates = {
            perCustomerRate: billingSettings?.perCustomerRate ?? 1,
            perTransactionRate: billingSettings?.perTransactionRate ?? 0.5,
            perFileRate: billingSettings?.perFileRate ?? 5,
            perUserRate: billingSettings?.perUserRate ?? 500,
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

        // Find the last bill's usage stats to calculate the delta
        const lastBill = billingHistory?.[0]; // History is sorted desc by createdAt
        const lastBilledUsage = lastBill?.usage ?? {
            totalCustomers: 0,
            totalTransactions: 0,
            totalUsers: 0,
            totalFiles: 0,
        };
        
        // --- ONE-TIME CHARGES (for new items since last bill) ---
        const deltaCustomers = Math.max(0, currentUsage.totalCustomers - lastBilledUsage.totalCustomers);
        const deltaTransactions = Math.max(0, currentUsage.totalTransactions - lastBilledUsage.totalTransactions);
        const deltaUsers = Math.max(0, currentUsage.totalUsers - lastBilledUsage.totalUsers);

        const customerCost = deltaCustomers * rates.perCustomerRate;
        const transactionCost = deltaTransactions * rates.perTransactionRate;
        const userCost = deltaUsers * rates.perUserRate;
    
        const oneTimeCharges = customerCost + transactionCost + userCost;

        // --- RECURRING CHARGES (Hosting + File Storage) ---
        let recurringCharges = 0;
        const lastBillDate = lastBill?.createdAt?.toDate ? lastBill.createdAt.toDate() : (lastBill?.createdAt ? new Date(lastBill.createdAt) : null);

        let startDate: Date | null = lastBillDate;

        if (!startDate) {
            // If no last bill, find the earliest customer creation date to start the clock
            const firstCustomerDate = customers?.reduce((earliest: Date | null, c) => {
                if (!c.createdAt) return earliest;
                const cDate = c.createdAt.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
                if (isNaN(cDate.getTime())) return earliest;
                return !earliest || cDate < earliest ? cDate : earliest;
            }, null);
            startDate = firstCustomerDate;
        }

        if (startDate) {
            const monthsPassed = differenceInCalendarMonths(new Date(), startDate);
            const monthlyFileCost = currentUsage.totalFiles * rates.perFileRate;
            recurringCharges = monthsPassed * (HOSTING_FEE_MONTHLY + monthlyFileCost);

        } else if (currentUsage.totalFiles > 0 || currentUsage.totalCustomers > 0) {
            // Fallback for the very first period of activity if no start date is found
            const monthlyFileCost = currentUsage.totalFiles * rates.perFileRate;
            recurringCharges = HOSTING_FEE_MONTHLY + monthlyFileCost;
        }
        
        const totalAccumulatedCharges = oneTimeCharges + recurringCharges;
        
        const isBillingThresholdReached = totalAccumulatedCharges >= BILLING_THRESHOLD;
        
        const outstandingAmount = billingHistory
            ?.filter(h => h.status === 'unpaid')
            .reduce((acc, h) => acc + h.amount, 0) ?? 0;

        return { 
            usage: currentUsage, 
            accumulatedCharges: totalAccumulatedCharges, 
            totalAmountDue: outstandingAmount, 
            isThresholdReached: isBillingThresholdReached 
        };
    }, [customers, transactions, users, billingSettings, billingHistory]);

    const handleGenerateBill = async () => {
        if (!firestore || !user || !usage || !isThresholdReached) return;

        setIsGenerating(true);
        const currentMonthKey = format(new Date(), 'yyyy-MM');
        const billId = currentMonthKey; // Use month as ID for idempotency for this period

        const newBill: BillingHistory = {
            id: billId,
            month: currentMonthKey,
            amount: accumulatedCharges,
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
              details: `Generated invoice for ${currentMonthKey} totaling ${formatCurrencyGYD(accumulatedCharges)}`
            });

            toast({ title: "Invoice Generated", description: `An invoice for ${currentMonthKey} has been created.`});
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not generate the invoice.' });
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


    const isLoading = customersLoading || transactionsLoading || usersLoading || settingsLoading || historyLoading || isProfileLoading || areSettingsLoading;

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Billing & Usage</h1>
                  <p className="text-muted-foreground">Monitor service usage and manage invoices.</p>
              </div>
               <Button onClick={handleGenerateBill} disabled={isGenerating || !isThresholdReached} size="lg">
                    {isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FilePlus className="mr-2 h-4 w-4" />}
                    {isThresholdReached ? 'Generate Invoice' : `Threshold Not Met (${formatCurrencyGYD(BILLING_THRESHOLD)})`}
                </Button>
            </div>
            
             <div className="grid gap-6 md:grid-cols-3">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Server /> Current Plan</CardTitle>
                        <CardDescription>Your current monthly hosting subscription.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <p className="text-4xl font-bold">Core</p>
                         <p className="text-muted-foreground">{formatCurrencyGYD(HOSTING_FEE_MONTHLY)} / month</p>
                    </CardContent>
                </Card>
                <Card className="bg-primary/5 border-primary/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Banknote />Total Amount Due</CardTitle>
                        <CardDescription>This is the sum of all unpaid invoices from previous months.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-12 w-1/2" /> : (
                            <p className="text-4xl font-bold text-primary">{formatCurrencyGYD(totalAmountDue)}</p>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Wallet />Accumulated Charges</CardTitle>
                        <CardDescription>Charges based on your usage matrix and hosting. An invoice can be generated once this exceeds {formatCurrencyGYD(BILLING_THRESHOLD)}.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-12 w-1/2" /> : (
                            <p className="text-4xl font-bold">{formatCurrencyGYD(accumulatedCharges)}</p>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Database Records</CardTitle><Database className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalCustomers}</div>}</CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Database Writes</CardTitle><DatabaseZap className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalTransactions}</div>}</CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Media Storage</CardTitle><File className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalFiles}</div>}</CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Admin Seats</CardTitle><UserSquare className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>{isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalUsers}</div>}</CardContent>
                </Card>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><History /> Billing History</CardTitle>
                    <CardDescription>A record of all generated monthly invoices and their usage snapshots.</CardDescription>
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
                                                <p>Database Records at billing: {item.usage.totalCustomers}</p>
                                                <p>Database Writes at billing: {item.usage.totalTransactions}</p>
                                                <p>Media Storage units at billing: {item.usage.totalFiles}</p>
                                                <p>Admin Seats at billing: {item.usage.totalUsers}</p>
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
                                <p className="mt-1 text-sm text-muted-foreground">Generated invoices will appear here once accumulated charges meet the threshold.</p>
                            </div>
                        )
                    )}
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>Ownership & Licensing Policy</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">{companyProfile?.name || 'The Licensee'}</span> is licensed for commercial use of this software product. Unauthorized reproduction or distribution is strictly prohibited.
                    </p>
                    <Separator />
                    <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
                        {landingPageSettings?.developerLogoUrl && (
                            <a href={landingPageSettings.developerLink || '#'} target="_blank" rel="noopener noreferrer" className="shrink-0">
                                <div className="relative h-16 w-16 rounded-full overflow-hidden border-2 border-primary/50">
                                    <Image src={landingPageSettings.developerLogoUrl} alt="Developer Logo" fill className="object-cover" />
                                </div>
                            </a>
                        )}
                        <div className="flex-1">
                            <p className="text-xs font-medium text-muted-foreground">A Product Of</p>
                            <p className="text-xl font-bold">{landingPageSettings?.developerName || 'Airdash'}</p>
                            <p className="text-sm text-muted-foreground">Airdash Data Center</p>
                        </div>
                        <div className="text-xs text-muted-foreground">
                            <p>Copyright © {new Date().getFullYear()} {landingPageSettings?.developerName || 'Airdash'}.</p>
                            <p>All Rights Reserved.</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
