
'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc, updateDoc, serverTimestamp, query, orderBy, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction, User as AppUser, BillingSettings, BillingHistory, CompanyProfile, LandingPageSettings, ActivityLog } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Loader2, UserSquare, Wallet, Banknote, History, FilePlus, File, Database, DatabaseZap, Server, Globe, Trash2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format, differenceInCalendarMonths } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { logActivity } from '@/lib/activity-log';
import Image from 'next/image';

const formatCurrencyUSD = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 2,
    }).format(amount);
};

const BILLING_THRESHOLD = 50000;
const HOSTING_FEE_MONTHLY = 7000;
const DOMAIN_FEE_MONTHLY = 3000; // $36,000 per year / 12 months
const WRITE_RATE = 1.6;
const DELETE_RATE = 10;
const RECORD_RATE = 3;
const USER_RATE = 500;
const FILE_RATE = 5;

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
    
    // Fetch deletion logs to calculate delete charges
    const { data: deleteLogs, isLoading: logsLoading } = useCollection<ActivityLog>(
        useMemoFirebase(() => firestore ? query(collection(firestore, 'activity_logs'), where('action', '==', 'delete')) : null, [firestore])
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

        // Find the last bill's usage stats to calculate the delta for one-time charges
        const lastBill = billingHistory?.[0]; // History is sorted desc by createdAt
        const lastBilledUsage = lastBill?.usage ?? {
            totalCustomers: 0,
            totalTransactions: 0,
            totalUsers: 0,
            totalFiles: 0,
        };
        
        // --- ONE-TIME CHARGES (Writes and Deletes) ---
        // 1. New Writes (since last bill)
        const deltaTransactions = Math.max(0, currentUsage.totalTransactions - lastBilledUsage.totalTransactions);
        const writeCharges = deltaTransactions * WRITE_RATE;

        // 2. New Deletes (since last bill)
        const lastBillDate = lastBill?.createdAt?.toDate ? lastBill.createdAt.toDate() : (lastBill?.createdAt ? new Date(lastBill.createdAt) : null);
        const deletesSinceLastBill = deleteLogs?.filter(log => {
            const logDate = log.timestamp?.toDate ? log.timestamp.toDate() : new Date(log.timestamp);
            return !lastBillDate || logDate > lastBillDate;
        }).length ?? 0;
        const deleteCharges = deletesSinceLastBill * DELETE_RATE;

        const oneTimeCharges = writeCharges + deleteCharges;

        // --- RECURRING CHARGES (Hosting, Domain, Seats, Records, Files) ---
        let recurringCharges = 0;
        let startDate: Date | null = lastBillDate;

        if (!startDate) {
            // Start the clock from the first activity if no last bill exists
            const firstActivityDate = customers?.reduce((earliest: Date | null, c) => {
                if (!c.createdAt) return earliest;
                const cDate = c.createdAt.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
                if (isNaN(cDate.getTime())) return earliest;
                return !earliest || cDate < earliest ? cDate : earliest;
            }, null);
            startDate = firstActivityDate;
        }

        if (startDate) {
            const monthsPassed = Math.max(1, differenceInCalendarMonths(new Date(), startDate));
            
            const monthlyBasePlan = HOSTING_FEE_MONTHLY + DOMAIN_FEE_MONTHLY;
            const monthlySeatCost = currentUsage.totalUsers * USER_RATE;
            const monthlyRecordCost = currentUsage.totalCustomers * RECORD_RATE;
            const monthlyFileCost = currentUsage.totalFiles * FILE_RATE;
            
            recurringCharges = monthsPassed * (monthlyBasePlan + monthlySeatCost + monthlyRecordCost + monthlyFileCost);

        } else if (currentUsage.totalFiles > 0 || currentUsage.totalCustomers > 0) {
            // Initial charge for the first month
            recurringCharges = (HOSTING_FEE_MONTHLY + DOMAIN_FEE_MONTHLY) 
                + (currentUsage.totalUsers * USER_RATE)
                + (currentUsage.totalCustomers * RECORD_RATE)
                + (currentUsage.totalFiles * FILE_RATE);
        }
        
        const totalAccumulatedCharges = oneTimeCharges + recurringCharges;
        const isBillingThresholdReached = totalAccumulatedCharges >= BILLING_THRESHOLD;
        
        const outstandingAmount = billingHistory
            ?.filter(h => h.status === 'unpaid')
            .reduce((acc, h) => acc + h.amount, 0) ?? 0;

        return { 
            usage: { ...currentUsage, totalDeletes: deletesSinceLastBill }, 
            accumulatedCharges: totalAccumulatedCharges, 
            totalAmountDue: outstandingAmount, 
            isThresholdReached: isBillingThresholdReached 
        };
    }, [customers, transactions, users, deleteLogs, billingHistory]);

    const handleGenerateBill = async () => {
        if (!firestore || !user || !usage || !isThresholdReached) return;

        setIsGenerating(true);
        const currentMonthKey = format(new Date(), 'yyyy-MM');
        const billId = currentMonthKey;

        const newBill: BillingHistory = {
            id: billId,
            month: currentMonthKey,
            amount: accumulatedCharges,
            status: 'unpaid',
            createdAt: serverTimestamp(),
            usage, // Snapshots the CUMULATIVE totals for next month's delta check
        };

        try {
            await setDoc(doc(firestore, 'billing_history', billId), newBill);
            
            logActivity({
              firestore,
              user,
              action: 'create',
              entityType: 'Billing',
              entityId: billId,
              details: `Generated invoice for ${currentMonthKey} totaling ${formatCurrencyUSD(accumulatedCharges)}`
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
              details: `Marked bill for ${historyId} as paid (${formatCurrencyUSD(amount)})`
            });
            
            toast({ title: "Payment Recorded", description: "The bill has been marked as paid."});
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not update payment status.' });
        } finally {
            setIsPaying(null);
        }
    }


    const isLoading = customersLoading || transactionsLoading || usersLoading || settingsLoading || historyLoading || isProfileLoading || areSettingsLoading || logsLoading;

    return (
        <div className="space-y-6">
            <div className="flex justify-end gap-4">
               <Button onClick={handleGenerateBill} disabled={isGenerating || !isThresholdReached} size="lg">
                    {isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FilePlus className="mr-2 h-4 w-4" />}
                    {isThresholdReached ? 'Generate Invoice' : `Threshold Not Met (${formatCurrencyUSD(BILLING_THRESHOLD)})`}
                </Button>
            </div>
            
             <div className="grid gap-6 md:grid-cols-3">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Server /> Monthly Base Plan</CardTitle>
                        <CardDescription>Your recurring core infrastructure fees.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                         <div className="flex justify-between items-center">
                            <span className="text-sm text-muted-foreground">Cloud Hosting</span>
                            <span className="font-semibold">{formatCurrencyUSD(HOSTING_FEE_MONTHLY)}</span>
                         </div>
                         <div className="flex justify-between items-center">
                            <span className="text-sm text-muted-foreground">Air Domain (36k/yr)</span>
                            <span className="font-semibold">{formatCurrencyUSD(DOMAIN_FEE_MONTHLY)}</span>
                         </div>
                         <Separator />
                         <p className="text-muted-foreground text-xs text-right">Total: {formatCurrencyUSD(HOSTING_FEE_MONTHLY + DOMAIN_FEE_MONTHLY)} / month</p>
                    </CardContent>
                </Card>
                <Card className="bg-primary/5 border-primary/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Banknote />Total Amount Due</CardTitle>
                        <CardDescription>The sum of all unpaid invoices issued previously.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-12 w-1/2" /> : (
                            <p className="text-4xl font-bold text-primary">{formatCurrencyUSD(totalAmountDue)}</p>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Wallet />Accumulated Charges</CardTitle>
                        <CardDescription>Usage and recurring storage charges since the last bill. Invoicing starts at {formatCurrencyUSD(BILLING_THRESHOLD)}.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-12 w-1/2" /> : (
                            <p className="text-4xl font-bold">{formatCurrencyUSD(accumulatedCharges)}</p>
                        )}
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Database Records</CardTitle><Database className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalCustomers}</div>}
                        <p className="text-[10px] text-muted-foreground">Recurring: {formatCurrencyUSD(RECORD_RATE)}/item/mo</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Database Writes</CardTitle><DatabaseZap className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalTransactions}</div>}
                        <p className="text-[10px] text-muted-foreground">One-time: {formatCurrencyUSD(WRITE_RATE)}/write</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Media Storage</CardTitle><File className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalFiles}</div>}
                        <p className="text-[10px] text-muted-foreground">Recurring: {formatCurrencyUSD(FILE_RATE)}/item/mo</p>
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Admin Seats</CardTitle><UserSquare className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalUsers}</div>}
                        <p className="text-[10px] text-muted-foreground">Recurring: {formatCurrencyUSD(USER_RATE)}/seat/mo</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Record Deletions</CardTitle><Trash2 className="h-4 w-4 text-muted-foreground" /></CardHeader>
                    <CardContent>
                        {isLoading ? <Skeleton className="h-8 w-1/4" /> : <div className="text-2xl font-bold">{usage.totalDeletes}</div>}
                        <p className="text-[10px] text-muted-foreground">One-time: {formatCurrencyUSD(DELETE_RATE)}/delete</p>
                    </CardContent>
                </Card>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><History /> Billing History</CardTitle>
                    <CardDescription>A record of issued invoices and their usage snapshots at generation time.</CardDescription>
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
                                            <p className="text-2xl font-bold">{formatCurrencyUSD(item.amount)}</p>
                                            <Separator />
                                            <div className="text-xs text-muted-foreground space-y-1 pt-2">
                                                <p>Total Records: {item.usage.totalCustomers}</p>
                                                <p>Total Writes: {item.usage.totalTransactions}</p>
                                                <p>Total Media Units: {item.usage.totalFiles}</p>
                                                <p>Total Admin Seats: {item.usage.totalUsers}</p>
                                                {item.usage.totalDeletes !== undefined && <p>Deletions in period: {item.usage.totalDeletes}</p>}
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
                                <p className="mt-1 text-sm text-muted-foreground">Issued invoices will appear here once accumulated charges exceed the threshold.</p>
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
                        <span className="font-semibold text-foreground">{companyProfile?.name || 'The Licensee'}</span> is licensed for commercial use of this software product. Storage, domain, and administrative seat charges reoccur monthly based on the current volume of data maintained in the system.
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
