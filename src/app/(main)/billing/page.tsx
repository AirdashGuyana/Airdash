'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, doc, setDoc, updateDoc, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { BillingHistory, CompanyProfile, LandingPageSettings } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import {
    Loader2, Banknote, History, FilePlus, DatabaseZap, FileSpreadsheet,
    ShieldCheck, BarChart3, LineChart, CheckCircle2, Clock, FileText,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { format, parse } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { logActivity } from '@/lib/activity-log';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { PricingSheet } from '@/components/pricing-sheet';

const BillingUsageChart = dynamic(
    () => import('@/components/billing/usage-chart').then(mod => mod.BillingUsageChart),
    { ssr: false, loading: () => <Skeleton className="h-[280px] w-full" /> }
);
const BillingChargesChart = dynamic(
    () => import('@/components/billing/charges-chart').then(mod => mod.BillingChargesChart),
    { ssr: false, loading: () => <Skeleton className="h-[280px] w-full" /> }
);

// ─── Constants ────────────────────────────────────────────────────────────────

/** Only events on or after this date are counted. Fresh start. */
const BILLING_START_DATE = new Date('2026-08-20T00:00:00.000Z');

const GGB_INJECTION_RATE_GYD = 800;
const FIU_DOWNLOAD_RATE_GYD = 1500;
const DECLARATION_RATE_GYD = 500;

const formatGYD = (amount: number) =>
    `GYD $${new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount)}`;

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BillingPage() {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const [isGenerating, setIsGenerating] = useState(false);
    const [isPaying, setIsPaying] = useState<string | null>(null);

    // ── Data Fetching ──────────────────────────────────────────────────────────
    const { data: ggbInjections, isLoading: ggbLoading } = useCollection<any>(
        useMemoFirebase(() => firestore ? collection(firestore, 'ggb_injections') : null, [firestore])
    );
    const { data: fiuDownloads, isLoading: fiuLoading } = useCollection<any>(
        useMemoFirebase(() => firestore ? collection(firestore, 'report_downloads') : null, [firestore])
    );
    const { data: declarationDownloads, isLoading: declarationLoading } = useCollection<any>(
        useMemoFirebase(() => firestore ? collection(firestore, 'declaration_downloads') : null, [firestore])
    );
    const billingHistoryQuery = useMemoFirebase(
        () => firestore ? query(collection(firestore, 'billing_history'), orderBy('createdAt', 'desc')) : null,
        [firestore]
    );
    const { data: billingHistory, isLoading: historyLoading } = useCollection<BillingHistory>(billingHistoryQuery);

    const companyProfileRef = useMemoFirebase(
        () => firestore ? doc(firestore, 'company_profile', 'main') : null, [firestore]
    );
    const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

    const landingPageSettingsRef = useMemoFirebase(
        () => firestore ? doc(firestore, 'landing_page_settings', 'main') : null, [firestore]
    );
    const { data: landingPageSettings } = useDoc<LandingPageSettings>(landingPageSettingsRef);

    // ── Calculation Logic ──────────────────────────────────────────────────────
    const { ggbCount, fiuCount, declarationCount, ggbCharge, fiuCharge, declarationCharge, accumulatedTotal, outstandingTotal } = useMemo(() => {
        const lastBill = billingHistory?.[0];
        const lastBillDate = lastBill?.createdAt?.toDate
            ? lastBill.createdAt.toDate()
            : lastBill?.createdAt ? new Date(lastBill.createdAt) : null;

        // Effective start: the later of BILLING_START_DATE and lastBillDate
        const countFrom = lastBillDate && lastBillDate > BILLING_START_DATE
            ? lastBillDate
            : BILLING_START_DATE;

        const toDate = (val: any): Date | null => {
            if (!val) return null;
            if (val?.toDate) return val.toDate();
            const d = new Date(val);
            return isNaN(d.getTime()) ? null : d;
        };

        const ggbFiltered = ggbInjections?.filter(item => {
            const d = toDate(item.createdAt);
            return d && d >= countFrom;
        }) ?? [];
        const ggbCount = ggbFiltered.length;

        const fiuFiltered = fiuDownloads?.filter(item => {
            const d = toDate(item.createdAt);
            return d && d >= countFrom;
        }) ?? [];
        const fiuCount = fiuFiltered.length;

        const declarationFiltered = declarationDownloads?.filter(item => {
            const d = toDate(item.createdAt);
            return d && d >= countFrom;
        }) ?? [];
        const declarationCount = declarationFiltered.length;

        const ggbCharge = ggbCount * GGB_INJECTION_RATE_GYD;
        const fiuCharge = fiuCount * FIU_DOWNLOAD_RATE_GYD;
        const declarationCharge = declarationFiltered.reduce((sum, item) => sum + (Number(item.charge) || DECLARATION_RATE_GYD), 0);
        const accumulatedTotal = ggbCharge + fiuCharge + declarationCharge;

        const outstandingTotal = billingHistory
            ?.filter(h => h.status === 'unpaid')
            .reduce((acc, h) => acc + h.amount, 0) ?? 0;

        return { ggbCount, fiuCount, declarationCount, ggbCharge, fiuCharge, declarationCharge, accumulatedTotal, outstandingTotal };
    }, [ggbInjections, fiuDownloads, declarationDownloads, billingHistory]);

    // ── Chart Data ─────────────────────────────────────────────────────────────
    const chartData = useMemo(() => {
        if (!billingHistory) return { usageTrends: [], financialHistory: [] };

        const sorted = [...billingHistory].sort((a, b) =>
            new Date(a.month).getTime() - new Date(b.month).getTime()
        );

        const usageTrends = sorted.map(item => ({
            month: format(parse(item.month, 'yyyy-MM', new Date()), 'MMM yy'),
            ggbInjections: item.usage.ggbInjectionsCount ?? 0,
            fiuDownloads: item.usage.fiuDownloadsCount ?? item.usage.reportDownloadsCount ?? 0,
            declarationDownloads: item.usage.declarationDownloadsCount ?? 0,
        }));

        const financialHistory = sorted.map(item => ({
            month: format(parse(item.month, 'yyyy-MM', new Date()), 'MMM yy'),
            amount: item.amount,
        }));

        return { usageTrends, financialHistory };
    }, [billingHistory]);

    // ── Handlers ───────────────────────────────────────────────────────────────
    const handleGenerateBill = async () => {
        if (!firestore || !user) return;
        setIsGenerating(true);
        const currentMonthKey = format(new Date(), 'yyyy-MM');
        const billId = `${currentMonthKey}-${Date.now()}`;
        const newBill: BillingHistory = {
            id: billId,
            month: currentMonthKey,
            amount: accumulatedTotal,
            status: 'unpaid',
            createdAt: serverTimestamp(),
            usage: {
                ggbInjectionsCount: ggbCount,
                ggbInjectionsCharge: ggbCharge,
                fiuDownloadsCount: fiuCount,
                fiuDownloadsCharge: fiuCharge,
                declarationDownloadsCount: declarationCount,
                declarationDownloadsCharge: declarationCharge,
            },
        };
        try {
            await setDoc(doc(firestore, 'billing_history', billId), newBill);
            logActivity({
                firestore, user, action: 'create', entityType: 'Billing', entityId: billId,
                details: `Generated invoice for ${currentMonthKey} — ${formatGYD(accumulatedTotal)}`,
            });
            toast({ title: 'Invoice Generated', description: `Invoice for ${currentMonthKey} created.` });
        } catch {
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
                paidAt: serverTimestamp(),
            });
            logActivity({
                firestore, user, action: 'update', entityType: 'Billing', entityId: historyId,
                details: `Settled invoice ${historyId} (${formatGYD(amount)})`,
            });
            toast({ title: 'Payment Recorded', description: 'The bill has been marked as paid.' });
        } catch {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not update payment status.' });
        } finally {
            setIsPaying(null);
        }
    };

    const isLoading = ggbLoading || fiuLoading || declarationLoading || historyLoading;

    const usageChartConfig = {
        ggbInjections: { label: 'GGB Injections', color: 'hsl(var(--chart-1))' },
        fiuDownloads: { label: 'FIU Downloads', color: 'hsl(var(--chart-2))' },
        declarationDownloads: { label: 'Declarations', color: 'hsl(var(--chart-3))' },
    };
    const financialChartConfig = {
        amount: { label: 'Amount (GYD)', color: 'hsl(var(--primary))' },
    };

    return (
        <div className="space-y-6">

            {/* ── Page Header ─────────────────────────────────────────────── */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Billing & Usage</h1>
                    <p className="text-sm text-muted-foreground mt-1">
                        Charges apply from <span className="font-medium text-foreground">20 August 2026</span> onwards.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <PricingSheet />
                    <Button
                        onClick={handleGenerateBill}
                        disabled={isGenerating || accumulatedTotal <= 0}
                        size="default"
                        className="rounded-xl font-bold shadow-sm"
                    >
                        {isGenerating
                            ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            : <FilePlus className="mr-2 h-4 w-4" />}
                        Generate Invoice
                    </Button>
                </div>
            </div>

            {/* ── Summary Cards ───────────────────────────────────────────── */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {/* GGB Injections */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">GGB Injections</CardTitle>
                        <DatabaseZap className="h-4 w-4 text-amber-500" />
                    </CardHeader>
                    <CardContent>
                        {isLoading
                            ? <Skeleton className="h-8 w-16" />
                            : <div className="text-2xl font-bold">{ggbCount}</div>}
                        <p className="text-xs text-muted-foreground mt-1">
                            {formatGYD(GGB_INJECTION_RATE_GYD)} per injection
                        </p>
                        {!isLoading && ggbCount > 0 && (
                            <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-1">{formatGYD(ggbCharge)} total</p>
                        )}
                    </CardContent>
                </Card>

                {/* FIU Excel Downloads */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">FIU Reports</CardTitle>
                        <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
                    </CardHeader>
                    <CardContent>
                        {isLoading
                            ? <Skeleton className="h-8 w-16" />
                            : <div className="text-2xl font-bold">{fiuCount}</div>}
                        <p className="text-xs text-muted-foreground mt-1">
                            {formatGYD(FIU_DOWNLOAD_RATE_GYD)} per report
                        </p>
                        {!isLoading && fiuCount > 0 && (
                            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mt-1">{formatGYD(fiuCharge)} total</p>
                        )}
                    </CardContent>
                </Card>

                {/* Yearly Declarations */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Declarations</CardTitle>
                        <FileText className="h-4 w-4 text-blue-500" />
                    </CardHeader>
                    <CardContent>
                        {isLoading
                            ? <Skeleton className="h-8 w-16" />
                            : <div className="text-2xl font-bold">{declarationCount}</div>}
                        <p className="text-xs text-muted-foreground mt-1">
                            {formatGYD(DECLARATION_RATE_GYD)} / doc (or $1k bundle)
                        </p>
                        {!isLoading && declarationCount > 0 && (
                            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mt-1">{formatGYD(declarationCharge)} total</p>
                        )}
                    </CardContent>
                </Card>

                {/* Accumulated (unbilled) */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Accumulated</CardTitle>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        {isLoading
                            ? <Skeleton className="h-8 w-32" />
                            : <div className="text-2xl font-bold">{formatGYD(accumulatedTotal)}</div>}
                        <p className="text-xs text-muted-foreground mt-1">Unbilled since last invoice</p>
                    </CardContent>
                </Card>

                {/* Outstanding balance */}
                <Card className="bg-primary/5 border-primary/20">
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">Outstanding</CardTitle>
                        <Banknote className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                        {isLoading
                            ? <Skeleton className="h-8 w-32" />
                            : <div className="text-2xl font-bold text-primary">{formatGYD(outstandingTotal)}</div>}
                        <p className="text-xs text-muted-foreground mt-1">Total unpaid invoices</p>
                    </CardContent>
                </Card>
            </div>

            {/* ── Rate Card ───────────────────────────────────────────────── */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-base">Pricing Schedule</CardTitle>
                        <CardDescription>All charges are in Guyanese Dollars (GYD). Effective 20 August 2026.</CardDescription>
                    </div>
                    <PricingSheet triggerVariant="outline" triggerSize="sm" />
                </CardHeader>
                <CardContent>
                    <div className="divide-y divide-border/50">
                        <div className="flex items-center justify-between py-3">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-amber-500/10 flex items-center justify-center">
                                    <DatabaseZap className="h-4 w-4 text-amber-500" />
                                </div>
                                <div>
                                    <p className="text-sm font-medium">GGB Batch Spreadsheet Injection</p>
                                    <p className="text-xs text-muted-foreground">Per successful injection batch into the GGB workbook</p>
                                </div>
                            </div>
                            <span className="font-bold text-lg">{formatGYD(GGB_INJECTION_RATE_GYD)}</span>
                        </div>
                        <div className="flex items-center justify-between py-3">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-emerald-500/10 flex items-center justify-center">
                                    <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
                                </div>
                                <div>
                                    <p className="text-sm font-medium">FIU Monthly Compliance Return</p>
                                    <p className="text-xs text-muted-foreground">Per generated FIU Excel report export</p>
                                </div>
                            </div>
                            <span className="font-bold text-lg">{formatGYD(FIU_DOWNLOAD_RATE_GYD)}</span>
                        </div>
                        <div className="flex items-center justify-between py-3">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-blue-500/10 flex items-center justify-center">
                                    <FileText className="h-4 w-4 text-blue-500" />
                                </div>
                                <div>
                                    <p className="text-sm font-medium">Yearly Declaration Compilation</p>
                                    <p className="text-xs text-muted-foreground">$500 for Word (.docx), $500 for Excel (.xlsx), or $1,000 for Both (Bundle)</p>
                                </div>
                            </div>
                            <span className="font-bold text-lg">{formatGYD(DECLARATION_RATE_GYD)} – {formatGYD(1000)}</span>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ── Charts ──────────────────────────────────────────────────── */}
            {billingHistory && billingHistory.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <BarChart3 className="h-4 w-4" /> Analytics
                        </CardTitle>
                        <CardDescription>Historical usage and financial trends from generated invoices.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="grid gap-6 md:grid-cols-2">
                            <div className="space-y-3">
                                <h4 className="text-sm font-semibold flex items-center gap-2">
                                    <LineChart className="h-4 w-4 text-primary" /> Usage Trends
                                </h4>
                                <BillingUsageChart data={chartData.usageTrends} config={usageChartConfig} />
                            </div>
                            <div className="space-y-3">
                                <h4 className="text-sm font-semibold flex items-center gap-2">
                                    <BarChart3 className="h-4 w-4 text-primary" /> Financial History
                                </h4>
                                <BillingChargesChart data={chartData.financialHistory} config={financialChartConfig} />
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* ── Invoice History ──────────────────────────────────────────── */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <History className="h-4 w-4" /> Invoice History
                    </CardTitle>
                    <CardDescription>All generated invoices. Click "Settle" to mark as paid.</CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <Skeleton className="h-48 w-full" />
                    ) : billingHistory && billingHistory.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {billingHistory.map(item => {
                                const isPaidItem = item.status === 'paid';
                                // Support both new (fiuDownloadsCount) and legacy (reportDownloadsCount) fields
                                const fiuCount = item.usage.fiuDownloadsCount ?? item.usage.reportDownloadsCount ?? 0;
                                const fiuCharge = item.usage.fiuDownloadsCharge ?? item.usage.reportDownloadsCharge ?? 0;
                                const decCount = item.usage.declarationDownloadsCount ?? 0;
                                const decCharge = item.usage.declarationDownloadsCharge ?? 0;

                                return (
                                    <Card key={item.id} className={isPaidItem ? 'bg-muted/40' : 'border-primary/30 shadow-sm'}>
                                        <CardHeader className="pb-2">
                                            <div className="flex justify-between items-start gap-2">
                                                <div>
                                                    <CardTitle className="text-base">
                                                        {format(new Date(item.month), 'MMMM yyyy')}
                                                    </CardTitle>
                                                    <CardDescription className="text-xs">
                                                        Issued {item.createdAt?.toDate
                                                            ? format(item.createdAt.toDate(), 'd MMM yyyy')
                                                            : '...'}
                                                    </CardDescription>
                                                </div>
                                                <Badge
                                                    variant={isPaidItem ? 'secondary' : 'default'}
                                                    className={!isPaidItem ? 'bg-destructive text-destructive-foreground border-none' : ''}
                                                >
                                                    {isPaidItem
                                                        ? <><CheckCircle2 className="h-3 w-3 mr-1" />PAID</>
                                                        : 'UNPAID'}
                                                </Badge>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-3 pb-3">
                                            <p className="text-2xl font-bold">{formatGYD(item.amount)}</p>
                                            <Separator />
                                            <div className="space-y-1 text-xs text-muted-foreground">
                                                <div className="flex justify-between">
                                                    <span>GGB Injections ({item.usage.ggbInjectionsCount ?? 0})</span>
                                                    <span className="font-medium text-foreground">{formatGYD(item.usage.ggbInjectionsCharge ?? 0)}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span>FIU Reports ({fiuCount})</span>
                                                    <span className="font-medium text-foreground">{formatGYD(fiuCharge)}</span>
                                                </div>
                                                {decCount > 0 && (
                                                    <div className="flex justify-between">
                                                        <span>Declarations ({decCount})</span>
                                                        <span className="font-medium text-foreground">{formatGYD(decCharge)}</span>
                                                    </div>
                                                )}
                                                {isPaidItem && item.paidAt && (
                                                    <p className="pt-1 text-green-600 dark:text-green-400">
                                                        Paid on {format(item.paidAt.toDate ? item.paidAt.toDate() : new Date(item.paidAt), 'd MMM yyyy')}
                                                    </p>
                                                )}
                                            </div>
                                        </CardContent>
                                        {!isPaidItem && (
                                            <CardFooter className="pt-0">
                                                <Button
                                                    onClick={() => handlePayBill(item.id, item.amount)}
                                                    disabled={isPaying === item.id}
                                                    className="w-full"
                                                    size="sm"
                                                >
                                                    {isPaying === item.id
                                                        ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                                                        : <Banknote className="mr-2 h-3.5 w-3.5" />}
                                                    Settle Invoice
                                                </Button>
                                            </CardFooter>
                                        )}
                                    </Card>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="text-center py-12 border-2 border-dashed rounded-xl">
                            <History className="mx-auto h-10 w-10 text-muted-foreground/40" />
                            <h3 className="mt-4 text-base font-medium">No Invoices Yet</h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Charges will accumulate above. Click "Generate Invoice" to issue a bill.
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ── Licensing Footer ─────────────────────────────────────────── */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <ShieldCheck className="h-4 w-4" /> Ownership & Licensing
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">{companyProfile?.name || 'The Licensee'}</span> is
                        licensed for commercial use of this software. Charges are billed per-use for GGB injections,
                        FIU Excel report downloads, and Yearly Declaration compilations, effective 20 August 2026.
                    </p>
                    <Separator />
                    <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
                        {landingPageSettings?.developerLogoUrl && (
                            <a href={landingPageSettings.developerLink || '#'} target="_blank" rel="noopener noreferrer" className="shrink-0">
                                <div className="relative h-14 w-14 rounded-full overflow-hidden border-2 border-primary/30">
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
