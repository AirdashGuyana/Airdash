

'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile, Queue } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Printer } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format, isValid } from 'date-fns';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import QRCode from 'qrcode';

const hslToHex = (h: number, s: number, l: number): string => {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};


function SingleReceipt({ transaction, customer, companyProfile }: { transaction: Transaction, customer: Customer, companyProfile: CompanyProfile | null }) {
    const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);

    useEffect(() => {
    if (typeof window !== 'undefined' && transaction.id) {
        const url = `${window.location.origin}/transactions/${transaction.id}/print`;
        const primaryColorValue = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
        const [h, s, l] = primaryColorValue.split(' ').map(val => parseFloat(val));
        const hexColor = hslToHex(h, s, l);

        QRCode.toDataURL(url, { 
            errorCorrectionLevel: 'H',
            width: 256,
            margin: 2,
            color: {
                dark: hexColor,
                light: '#00000000' // Transparent background
            }
        }, (err, url) => {
            if (err) {
                console.error('Failed to generate QR code:', err);
                return;
            }
            setQrCodeUrl(url);
        });
    }
  }, [transaction.id]);

    const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'N/A';
        try {
            if (dateStr.includes('.')) {
                const [day, month, year] = dateStr.split('.');
                const parsedDate = new Date(`${year}-${month}-${day}`);
                if (isValid(parsedDate)) {
                return format(parsedDate, 'd MMMM yyyy');
                }
            }
            const parsedDate = new Date(dateStr);
            if (isValid(parsedDate)) {
                return format(parsedDate, 'd MMMM yyyy');
            }
            return dateStr;
        } catch (e) {
            return dateStr;
        }
    };
    
    const fullName = `${customer.firstName} ${customer.lastName}`;

    return (
        <Card className="shadow-lg print:shadow-none print:border-none print:rounded-none break-inside-avoid mb-8">
            <CardHeader className="bg-primary/5 print:bg-transparent">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            {companyProfile?.logoUrl ? (
                                <div className="relative h-20 w-20">
                                    <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover rounded-full" />
                                </div>
                            ) : null}
                            <h1 className="text-2xl font-bold text-primary">{companyProfile?.name || 'Adroit Admin'}</h1>
                        </div>
                        <p className="text-muted-foreground">Transaction Receipt</p>
                    </div>
                    <div className="text-left sm:text-right">
                        <p className="font-semibold">{formatDate(transaction.date)}</p>
                        <p className="text-sm text-muted-foreground">Transaction ID: {transaction.id}</p>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
                 <div className="grid sm:grid-cols-2 gap-6">
                        <div>
                        <h3 className="font-semibold mb-2">Customer Details</h3>
                        <div className="text-sm text-muted-foreground space-y-1">
                            <p className="font-medium text-foreground">{fullName}</p>
                            {customer.address && <p>{customer.address}</p>}
                            {transaction.phoneNumber && <p>{transaction.phoneNumber}</p>}
                            <p>TIN: {customer.tin}</p>
                            <p>{customer.idType}: {customer.idNumber}</p>
                        </div>
                    </div>
                    <div>
                            <h3 className="font-semibold mb-2">Transaction Info</h3>
                            <div className="text-sm text-muted-foreground space-y-1">
                            <p>District: {transaction.district}</p>
                            <p>SD Number: {transaction.sdNumber}</p>
                            </div>
                    </div>
                </div>
                
                <Separator />

                <div>
                    <h3 className="font-semibold mb-2">Purchase Summary</h3>
                    <div className="flow-root">
                        <div className="-mx-6 -my-2">
                        <div className="py-2 px-6 flex justify-between">
                            <p>Amount (DWT)</p>
                            <p>{transaction.amountDwt.toFixed(2)}</p>
                        </div>
                            <div className="py-2 px-6 flex justify-between">
                            <p>Price (DWT)</p>
                            <p>{formatCurrency(transaction.priceDwt)}</p>
                        </div>
                            <div className="py-2 px-6 flex justify-between bg-primary/5 font-semibold text-primary">
                            <p>Total</p>
                            <p>{formatCurrency(transaction.total)}</p>
                        </div>
                        </div>
                    </div>
                </div>

                    <Separator />

                <div>
                    <h3 className="font-semibold mb-2">Tax Calculation</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
                            <div className="space-y-1">
                            <p className="text-muted-foreground">ER$</p>
                            <p className="font-medium">{formatCurrency(transaction.er)}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-muted-foreground">US Rate</p>
                            <p className="font-medium">{formatCurrency(transaction.usRate)}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-muted-foreground">G$</p>
                            <p className="font-medium">{formatCurrency(transaction.g)}</p>
                        </div>
                        <div className="space-y-1">
                            <p className="text-muted-foreground">R$</p>
                            <p className="font-medium">{formatCurrency(transaction.r)}</p>
                        </div>
                            <div className="space-y-1">
                            <p className="text-muted-foreground">T$</p>
                            <p className="font-medium">{formatCurrency(transaction.t)}</p>
                        </div>
                    </div>
                </div>

                <Separator />
                <div className="grid grid-cols-2 gap-12 flex-1 pt-8">
                    <div className="border-t border-foreground pt-2 text-center">
                        <p className="font-medium">Managing Director</p>
                    </div>
                    <div className="border-t border-foreground pt-2 text-center">
                        <p className="font-medium">Received by</p>
                    </div>
                </div>
                
                 <div className="flex justify-between items-center gap-4 pt-8">
                    {qrCodeUrl && (
                        <div className="relative h-24 w-24">
                            <Image src={qrCodeUrl} alt="Receipt QR Code" fill className="object-contain"/>
                        </div>
                    )}
                    <div className="w-48 h-24 border-2 border-dashed flex items-center justify-center ml-auto">
                        <span className="text-muted-foreground text-sm">Official Stamp</span>
                    </div>
                </div>

                <div className="text-center text-xs text-muted-foreground pt-8">
                    <p className="font-semibold">Licensed Gold Trader</p>
                    <p>{companyProfile?.name}</p>
                    <p>{companyProfile?.address}</p>
                    <p>{companyProfile?.phone}</p>
                </div>

            </CardContent>
        </Card>
    );
}

function FullReceipt({ transactionId }: { transactionId: string }) {
    const firestore = useFirestore();
    
    const transactionRef = useMemoFirebase(() => doc(firestore, 'transactions', transactionId), [firestore, transactionId]);
    const { data: transaction, isLoading: txLoading } = useDoc<Transaction>(transactionRef);

    const customerRef = useMemoFirebase(() => transaction ? doc(firestore, 'customers', transaction.customerId) : null, [firestore, transaction]);
    const { data: customer, isLoading: customerLoading } = useDoc<Customer>(customerRef);
    
    const companyProfileRef = useMemoFirebase(() => doc(firestore, 'company_profile', 'main'), [firestore]);
    const { data: companyProfile, isLoading: profileLoading } = useDoc<CompanyProfile>(companyProfileRef);

    if (txLoading || customerLoading || profileLoading) {
        return <Skeleton className="h-[700px] w-full mb-8" />;
    }

    if (!transaction || !customer) {
        return null;
    }

    return <SingleReceipt transaction={transaction} customer={customer} companyProfile={companyProfile} />;
}

export default function PrintAllReceiptsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { user } = useUser();
  
  const [transactionIds, setTransactionIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isClearing, setIsClearing] = useState(false);

  const queueRef = useMemoFirebase(() => doc(firestore, 'queues', 'print_queue'), [firestore]);
  const { data: queue, isLoading: isQueueLoading } = useDoc<Queue>(queueRef);

  useEffect(() => {
    if (!isQueueLoading && queue) {
      const idsToProcess = queue.transactionIds || [];
      if (idsToProcess.length > 0) {
        setTransactionIds(idsToProcess);
        setIsClearing(true);
        
        const batch = writeBatch(firestore);
        
        // Clear the queue document
        batch.update(queueRef, { transactionIds: [] });
        
        // Update each transaction
        idsToProcess.forEach(id => {
          const txRef = doc(firestore, 'transactions', id);
          batch.update(txRef, { isPrinted: true });
        });
        
        batch.commit().then(() => {
          logActivity({
            firestore,
            user,
            action: 'update',
            entityType: 'Transaction',
            entityId: 'batch',
            details: `Batch printed ${idsToProcess.length} receipts and cleared queue.`
          });
          setIsClearing(false);
          setIsLoading(false);
        }).catch(error => {
          console.error("Failed to clear queue:", error);
          setIsClearing(false);
          setIsLoading(false);
        });

      } else {
        setIsLoading(false);
      }
    }
  }, [isQueueLoading, queue, firestore, user, queueRef]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin mr-2" /> Preparing batch for printing...
      </div>
    );
  }

  return (
    <div className="bg-muted/40 min-h-screen p-4 sm:p-8 print:p-0 print:bg-white">
        <style jsx global>{`
            @media print {
                body {
                    -webkit-print-color-adjust: exact;
                    print-color-adjust: exact;
                }
                .no-print {
                    display: none;
                }
                @page {
                  size: auto;
                  margin: 20mm;
                }
            }
        `}</style>

        <div className="max-w-2xl mx-auto">
            <div className="no-print flex justify-between items-center mb-6 gap-4">
                 <Button onClick={() => router.back()} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <Button onClick={() => window.print()} disabled={transactionIds.length === 0}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print All Receipts ({transactionIds.length})
                </Button>
            </div>
            
            {transactionIds.length > 0 ? (
                transactionIds.map(id => <FullReceipt key={id} transactionId={id} />)
            ) : (
                <Card>
                    <CardHeader><h1 className="text-xl font-semibold">Queue is Empty</h1></CardHeader>
                    <CardContent><p>There are no receipts to print.</p></CardContent>
                </Card>
            )}
        </div>
    </div>
  );
}
