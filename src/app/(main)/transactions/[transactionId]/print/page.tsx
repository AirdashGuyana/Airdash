

'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, updateDoc, arrayRemove } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Printer } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format, isValid } from 'date-fns';
import Image from 'next/image';
import { useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';

export default function PrintReceiptPage() {
  const { transactionId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();
  const { user } = useUser();
  const { toast } = useToast();

  const transactionRef = useMemoFirebase(() => {
    if (!firestore || !transactionId) return null;
    return doc(firestore, 'transactions', transactionId as string);
  }, [firestore, transactionId]);

  const { data: transaction, isLoading: isTransactionLoading } = useDoc<Transaction>(transactionRef);

  const customerRef = useMemoFirebase(() => {
    if (!firestore || !transaction?.customerId) return null;
    return doc(firestore, 'customers', transaction.customerId);
  }, [firestore, transaction?.customerId]);

  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);
  
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  useEffect(() => {
    if (transaction && firestore && user) {
        // Only run this logic if the transaction is not already marked as printed.
        // This prevents re-running logic when an already-printed customer receipt is viewed again,
        // and correctly handles the case where a queued item is printed.
        if (transaction.isPrinted === false) {
            const queueRef = doc(firestore, 'queues', 'print_queue');
            const txRef = doc(firestore, 'transactions', transaction.id);

            // Using Promises to run updates in parallel
            Promise.all([
                updateDoc(queueRef, { transactionIds: arrayRemove(transaction.id) }),
                updateDoc(txRef, { isPrinted: true })
            ]).then(() => {
                logActivity({
                  firestore,
                  user,
                  action: 'update',
                  entityType: 'Transaction',
                  entityId: transaction.id,
                  details: `Printed receipt for ${transaction.customerName} and removed from queue.`
                });
                toast({
                    title: "Queue Updated",
                    description: "Transaction removed from the print queue.",
                });
            }).catch((error) => {
                console.error("Failed to update print status or queue:", error);
                // Non-critical error, so we don't show a destructive toast unless needed.
            });
        }
    }
  }, [transaction, firestore, user, toast]);

  const isLoading = isTransactionLoading || isCustomerLoading || isProfileLoading;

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

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!transaction || !customer) {
    return (
      <div className="flex h-screen items-center justify-center p-4">
        <Card>
            <CardHeader><h1 className="text-xl font-semibold">Not Found</h1></CardHeader>
            <CardContent><p>The transaction or customer could not be found.</p></CardContent>
        </Card>
      </div>
    );
  }
  
  const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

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
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Receipt
                </Button>
            </div>
            
            <Card className="shadow-lg print:shadow-none print:border-none print:rounded-none">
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
                                <p className="font-medium text-foreground">{customer.name}</p>
                                {customer.address && <p>{customer.address}</p>}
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

                     <div className="grid grid-cols-2 gap-12 pt-16">
                        <div className="border-t border-foreground pt-2 text-center">
                            <p className="font-medium">Managing Director</p>
                        </div>
                        <div className="border-t border-foreground pt-2 text-center">
                            <p className="font-medium">Received by</p>
                        </div>
                    </div>
                    
                    <div className="flex justify-end pt-8">
                        <div className="w-48 h-24 border-2 border-dashed flex items-center justify-center">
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
        </div>
    </div>
  );
}
