'use client';

import { useEffect, useRef, useState } from 'react';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { Customer, Transaction } from '@/lib/types';
import {
    Loader2, Upload, ZoomIn, X, ChevronRight, TrendingUp,
    Hash, MapPin, Phone, IdCard, FileText, CreditCard, BadgeInfo,
    Printer, Calendar, Scale, Percent, DollarSign, ArrowLeft,
    AlertCircle, CheckCircle2, CloudUpload, Receipt
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import Link from 'next/link';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useCollection } from '@/firebase/firestore/use-collection';
import { format, parse } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

// ─── Helpers ────────────────────────────────────────────────────────────────

const toTitleCase = (str: string) => {
    if (!str) return '';
    return str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase());
};

const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    try {
        let date: Date;
        if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
            date = parse(dateStr, 'dd.MM.yyyy', new Date());
        } else {
            date = new Date(dateStr);
        }
        if (!isNaN(date.getTime())) return format(date, 'd MMM yyyy, h:mm a');
        return dateStr;
    } catch {
        return dateStr;
    }
};

const idTypeLabel = (type: string) => {
    const map: Record<string, string> = { ID: 'National ID', PASSPORT: 'Passport', DRIVERS: "Driver's Licence" };
    return map[type] || type;
};

// ─── ID Image Card ───────────────────────────────────────────────────────────

function IdImageCard({
    label,
    imageUrl,
    customerId,
    side,
    onUploaded,
}: {
    label: string;
    imageUrl?: string;
    customerId: string;
    side: 'front' | 'back';
    onUploaded: (url: string) => void;
}) {
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [uploadSuccess, setUploadSuccess] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { toast } = useToast();

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Basic validation
        if (!file.type.startsWith('image/')) {
            setUploadError('Please select an image file.');
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            setUploadError('Image must be under 10MB.');
            return;
        }

        setUploading(true);
        setUploadError(null);
        setUploadSuccess(false);

        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('customerId', customerId);
            formData.append('side', side);

            const res = await fetch('/api/portal/upload-id', { method: 'POST', body: formData });
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || 'Upload failed.');

            onUploaded(data.publicUrl);
            setUploadSuccess(true);
            toast({ title: 'ID Uploaded', description: `Your ID ${label} has been saved successfully.` });
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Upload failed.';
            setUploadError(msg);
            toast({ variant: 'destructive', title: 'Upload Failed', description: msg });
        } finally {
            setUploading(false);
        }
    };

    if (imageUrl) {
        return (
            <>
                <div
                    className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-xl border border-border/50 shadow-sm group"
                    onClick={() => setLightboxOpen(true)}
                >
                    <Image src={imageUrl} alt={`ID ${label}`} fill className="object-cover transition-transform group-hover:scale-105" />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <ZoomIn className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <div className="absolute bottom-2 right-2">
                        <Badge variant="secondary" className="text-xs shadow">Click to enlarge</Badge>
                    </div>
                </div>

                <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
                    <DialogContent className="max-w-3xl w-full p-2">
                        <div className="relative w-full aspect-[16/9] overflow-hidden rounded-lg">
                            <Image src={imageUrl} alt={`ID ${label}`} fill className="object-contain" />
                        </div>
                    </DialogContent>
                </Dialog>
            </>
        );
    }

    return (
        <div className="aspect-[16/9] w-full flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border/60 bg-muted/40 gap-3 p-4">
            {uploading ? (
                <>
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    <p className="text-sm text-muted-foreground">Uploading...</p>
                </>
            ) : uploadSuccess ? (
                <>
                    <CheckCircle2 className="h-6 w-6 text-green-500" />
                    <p className="text-sm text-muted-foreground">Uploaded! Refresh to view.</p>
                </>
            ) : (
                <>
                    <CloudUpload className="h-6 w-6 text-muted-foreground" />
                    <div className="text-center">
                        <p className="text-sm text-muted-foreground">No {label} uploaded yet</p>
                        {uploadError && <p className="text-xs text-destructive mt-1">{uploadError}</p>}
                    </div>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        className="gap-1.5"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Upload {label}
                    </Button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleFileChange}
                    />
                </>
            )}
        </div>
    );
}

// ─── Transaction Detail Sheet ─────────────────────────────────────────────────

function TransactionDetailSheet({
    transaction,
    open,
    onClose,
}: {
    transaction: Transaction | null;
    open: boolean;
    onClose: () => void;
}) {
    if (!transaction) return null;

    const DetailRow = ({ icon: Icon, label, value, highlight }: { icon: React.ElementType; label: string; value: string | number; highlight?: boolean }) => (
        <div className={cn('flex items-start gap-3 py-3 border-b border-border/50 last:border-0', highlight && 'py-4')}>
            <div className={cn('mt-0.5 p-1.5 rounded-md', highlight ? 'bg-primary/10' : 'bg-muted')}>
                <Icon className={cn('h-4 w-4', highlight ? 'text-primary' : 'text-muted-foreground')} />
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className={cn('font-medium mt-0.5 break-words', highlight && 'text-xl text-primary font-bold')}>{value}</p>
            </div>
        </div>
    );

    return (
        <Sheet open={open} onOpenChange={onClose}>
            <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
                <SheetHeader className="pb-4 border-b border-border/50">
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" className="h-8 w-8 -ml-1" onClick={onClose}>
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                        <SheetTitle className="text-base">Transaction Details</SheetTitle>
                    </div>
                    <p className="text-xs text-muted-foreground pl-9">{formatDate(transaction.date)}</p>
                </SheetHeader>

                <div className="py-2">
                    {/* Total — most prominent */}
                    <div className="my-4 rounded-xl bg-primary/5 border border-primary/20 p-4 text-center">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Total Amount</p>
                        <p className="text-3xl font-bold text-primary">{formatCurrency(transaction.total)}</p>
                    </div>

                    <div className="space-y-0">
                        <DetailRow icon={Hash} label="SD Number" value={transaction.sdNumber} />
                        <DetailRow icon={MapPin} label="District" value={transaction.district} />
                        <DetailRow icon={Calendar} label="Date" value={formatDate(transaction.date)} />
                    </div>

                    <Separator className="my-3" />

                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Weight & Purity</p>
                    <div className="space-y-0">
                        <DetailRow icon={Scale} label="Amount (DWT)" value={`${transaction.amountDwt} dwt`} />
                        <DetailRow icon={Scale} label="Gross (DWT)" value={`${transaction.grossDwt} dwt`} />
                        {transaction.purity !== undefined && (
                            <DetailRow icon={Percent} label="Purity" value={`${transaction.purity}%`} />
                        )}
                        {transaction.beforeSmelt !== undefined && (
                            <DetailRow icon={Scale} label="Before Smelt" value={`${transaction.beforeSmelt} dwt`} />
                        )}
                        {transaction.dryWeight !== undefined && (
                            <DetailRow icon={Scale} label="Dry Weight" value={`${transaction.dryWeight} dwt`} />
                        )}
                    </div>

                    <Separator className="my-3" />

                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Rates & Breakdown</p>
                    <div className="space-y-0">
                        <DetailRow icon={DollarSign} label="Exchange Rate (ER)" value={`${transaction.er}`} />
                        <DetailRow icon={DollarSign} label="US Rate" value={`${transaction.usRate} USD/dwt`} />
                        <DetailRow icon={TrendingUp} label="G" value={transaction.g} />
                        <DetailRow icon={TrendingUp} label="R" value={transaction.r} />
                        <DetailRow icon={TrendingUp} label="T" value={transaction.t} />
                    </div>
                </div>

                <div className="sticky bottom-0 pt-4 bg-background border-t border-border/50">
                    <Button asChild className="w-full gap-2" variant="outline">
                        <Link href={`/transactions/${transaction.id}/print`} target="_blank">
                            <Printer className="h-4 w-4" />
                            Print Receipt
                        </Link>
                    </Button>
                </div>
            </SheetContent>
        </Sheet>
    );
}

// ─── Transaction List Item ───────────────────────────────────────────────────

function TransactionListItem({ transaction, onClick }: { transaction: Transaction; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="w-full flex items-center gap-4 px-4 py-3.5 hover:bg-muted/50 active:bg-muted transition-colors rounded-lg text-left group"
        >
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Receipt className="h-4 w-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{formatDate(transaction.date)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                    SD {transaction.sdNumber} · {transaction.district}
                </p>
            </div>
            <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-primary">{formatCurrency(transaction.total)}</p>
                <ChevronRight className="h-4 w-4 text-muted-foreground ml-auto mt-1 group-hover:translate-x-0.5 transition-transform" />
            </div>
        </button>
    );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function CustomerDashboardPage() {
    const [customerId, setCustomerId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'profile' | 'transactions'>('profile');
    const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
    const [idFrontUrl, setIdFrontUrl] = useState<string | undefined>(undefined);
    const [idBackUrl, setIdBackUrl] = useState<string | undefined>(undefined);
    const firestore = useFirestore();

    useEffect(() => {
        setCustomerId(sessionStorage.getItem('customerId'));
    }, []);

    // Listen to the layout's tab selection via MutationObserver on the data-portal-tab attribute
    useEffect(() => {
        const wrapper = document.querySelector('[data-portal-tab]');
        if (!wrapper) return;

        const observer = new MutationObserver(() => {
            const tab = wrapper.getAttribute('data-portal-tab') as 'profile' | 'transactions' | null;
            if (tab) setActiveTab(tab);
        });
        observer.observe(wrapper, { attributes: true, attributeFilter: ['data-portal-tab'] });
        // Read initial value
        const initial = wrapper.getAttribute('data-portal-tab') as 'profile' | 'transactions' | null;
        if (initial) setActiveTab(initial);
        return () => observer.disconnect();
    }, []);

    const customerRef = useMemoFirebase(() => customerId ? doc(firestore, 'customers', customerId) : null, [firestore, customerId]);
    const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);

    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore || !customerId) return null;
        return query(collection(firestore, 'transactions'), where('customerId', '==', customerId));
    }, [firestore, customerId]);
    const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

    // Sync ID URLs from customer doc (allows optimistic update after upload)
    useEffect(() => {
        if (customer) {
            setIdFrontUrl(customer.idImageUrlFront);
            setIdBackUrl(customer.idImageUrlBack);
        }
    }, [customer]);

    if (isCustomerLoading || areTransactionsLoading) {
        return (
            <div className="flex h-64 w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!customer) {
        return (
            <div className="flex flex-col items-center justify-center gap-3 h-64 text-center">
                <AlertCircle className="h-8 w-8 text-muted-foreground" />
                <p className="text-muted-foreground">Could not load your account. Please log in again.</p>
            </div>
        );
    }

    const sortedTransactions = [...(transactions || [])].sort((a, b) => {
        const da = new Date(a.date).getTime();
        const db = new Date(b.date).getTime();
        return isNaN(db) || isNaN(da) ? 0 : db - da;
    });

    const totalValue = sortedTransactions.reduce((sum, t) => sum + (t.total || 0), 0);

    // ── Render Sections ──
    const ProfileSection = (
        <div className="space-y-5">
            {/* Account Info Card */}
            <Card className="border-border/50 shadow-sm">
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <BadgeInfo className="h-4 w-4 text-primary" />
                        Your Information
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-0 text-sm divide-y divide-border/50">
                    {[
                        { icon: CreditCard, label: 'Account Number', value: customer.accountNumber },
                        { icon: Phone, label: 'Phone', value: customer.phoneNumber || 'N/A' },
                        { icon: MapPin, label: 'Address', value: customer.address ? `${customer.address}, Guyana` : 'N/A' },
                    ].map(({ icon: Icon, label, value }) => (
                        <div key={label} className="flex items-center gap-3 py-3">
                            <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div className="flex-1 min-w-0">
                                <p className="text-xs text-muted-foreground">{label}</p>
                                <p className="font-medium mt-0.5 truncate">{value}</p>
                            </div>
                        </div>
                    ))}
                    <div className="flex items-center gap-3 py-3">
                        <IdCard className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                            <p className="text-xs text-muted-foreground">ID</p>
                            <p className="font-medium mt-0.5">
                                {customer.idNumber}
                                <span className="ml-2 text-xs text-muted-foreground font-normal">({idTypeLabel(customer.idType)})</span>
                            </p>
                        </div>
                    </div>
                    {customer.tin && (
                        <div className="flex items-center gap-3 py-3">
                            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div className="flex-1 min-w-0">
                                <p className="text-xs text-muted-foreground">TIN</p>
                                <p className="font-medium mt-0.5">{customer.tin}</p>
                            </div>
                        </div>
                    )}
                    {customer.sdNumbers && customer.sdNumbers.length > 0 && (
                        <div className="flex items-start gap-3 py-3">
                            <Hash className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                                <p className="text-xs text-muted-foreground mb-1.5">SD Numbers</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {customer.sdNumbers.map(sd => (
                                        <Badge key={sd} variant="secondary" className="text-xs">{sd}</Badge>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ID Documents Card */}
            <Card className="border-border/50 shadow-sm">
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <IdCard className="h-4 w-4 text-primary" />
                        ID Documents
                    </CardTitle>
                    <CardDescription className="text-xs">
                        {idFrontUrl || idBackUrl
                            ? 'Your ID documents are on file.'
                            : 'Your ID has not been uploaded yet. You can upload it below.'}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div>
                        <p className="text-sm font-medium mb-2">Front</p>
                        <IdImageCard
                            label="Front"
                            imageUrl={idFrontUrl}
                            customerId={customer.id}
                            side="front"
                            onUploaded={(url) => setIdFrontUrl(url)}
                        />
                    </div>
                    <div>
                        <p className="text-sm font-medium mb-2">Back</p>
                        <IdImageCard
                            label="Back"
                            imageUrl={idBackUrl}
                            customerId={customer.id}
                            side="back"
                            onUploaded={(url) => setIdBackUrl(url)}
                        />
                    </div>
                </CardContent>
            </Card>
        </div>
    );

    const TransactionsSection = (
        <Card className="border-border/50 shadow-sm">
            <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-primary" />
                    Transaction History
                </CardTitle>
                <CardDescription className="text-xs">
                    {sortedTransactions.length} transaction{sortedTransactions.length !== 1 ? 's' : ''} · Total: {formatCurrency(totalValue)}
                </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                {sortedTransactions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                        <Receipt className="h-8 w-8 text-muted-foreground/40" />
                        <p className="text-sm text-muted-foreground">No transactions yet.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-border/30 px-2 pb-2">
                        {sortedTransactions.map(t => (
                            <TransactionListItem
                                key={t.id}
                                transaction={t}
                                onClick={() => setSelectedTransaction(t)}
                            />
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );

    return (
        <div className="space-y-5">
            {/* Hero Welcome Card */}
            <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20 p-5 sm:p-6">
                <p className="text-xs text-primary/70 font-medium uppercase tracking-wide mb-1">Welcome back</p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    {toTitleCase(customer.name)}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">Account: <span className="font-semibold text-foreground">{customer.accountNumber}</span></p>
                <div className="flex gap-4 mt-4 pt-4 border-t border-border/30">
                    <div>
                        <p className="text-xs text-muted-foreground">Total Transactions</p>
                        <p className="text-xl font-bold">{sortedTransactions.length}</p>
                    </div>
                    <div className="border-l border-border/50 pl-4">
                        <p className="text-xs text-muted-foreground">Total Value</p>
                        <p className="text-xl font-bold text-primary">{formatCurrency(totalValue)}</p>
                    </div>
                </div>
            </div>

            {/* Desktop: side-by-side layout */}
            <div className="hidden sm:grid sm:grid-cols-5 gap-5">
                <div className="sm:col-span-2">{ProfileSection}</div>
                <div className="sm:col-span-3">{TransactionsSection}</div>
            </div>

            {/* Mobile: tab-driven layout */}
            <div className="sm:hidden">
                {activeTab === 'profile' ? ProfileSection : TransactionsSection}
            </div>

            {/* Transaction Detail Sheet */}
            <TransactionDetailSheet
                transaction={selectedTransaction}
                open={!!selectedTransaction}
                onClose={() => setSelectedTransaction(null)}
            />
        </div>
    );
}