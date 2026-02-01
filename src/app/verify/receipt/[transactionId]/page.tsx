

'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, CheckCircle, XCircle } from 'lucide-react';
import { format, isValid, parse } from 'date-fns';
import Image from 'next/image';

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    try {
        let date: Date;
        if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
            date = parse(dateStr, 'dd.MM.yyyy', new Date());
        } else {
            date = new Date(dateStr);
        }
        if (!isValid(date)) {
            return dateStr;
        }
        return format(date, 'd MMMM yyyy, h:mm a');
    } catch (e) {
        return dateStr;
    }
};

export default function VerifyReceiptPage() {
  const { transactionId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();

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

  const isLoading = isTransactionLoading || isCustomerLoading || isProfileLoading;

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-muted p-4">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="mt-4 text-muted-foreground">Verifying Receipt...</p>
      </div>
    );
  }

  if (!transaction || !customer) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-muted p-4 text-center">
        <Card className="max-w-md w-full shadow-lg">
            <CardHeader className="items-center">
                <XCircle className="h-16 w-16 text-destructive mb-4" />
                <CardTitle className="text-2xl">Receipt Not Found</CardTitle>
                <CardDescription>
                    The transaction ID is invalid or the receipt has been deleted. Please check the ID and try again.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={() => router.push('/')} className="w-full">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Homepage
                </Button>
            </CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted p-4">
        <Card className="max-w-md w-full shadow-2xl shadow-green-500/10">
            <CardHeader className="items-center text-center bg-green-50 dark:bg-green-900/20 p-6 rounded-t-lg">
                <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
                <CardTitle className="text-2xl text-green-600 dark:text-green-400">Official Receipt Verified</CardTitle>
                <CardDescription>
                    This is an authentic transaction record from {companyProfile?.name || 'our company'}.
                </CardDescription>
                 {companyProfile?.logoUrl && (
                    <div className="relative h-20 w-20 rounded-full overflow-hidden border-4 border-white mt-4">
                        <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                    </div>
                )}
            </CardHeader>
            <CardContent className="p-6 space-y-4">
                <div className="flex justify-between items-center text-lg">
                    <span className="text-muted-foreground">Total Paid:</span>
                    <span className="font-bold text-xl">{formatCurrency(transaction.total)}</span>
                </div>
                 <div className="border-t pt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Customer:</span>
                        <span className="font-medium">{toTitleCase(customer.name)}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Date:</span>
                        <span className="font-medium">{formatDate(transaction.date)}</span>
                    </div>
                    {transaction.purity && (
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Purity:</span>
                            <span className="font-medium">{transaction.purity}%</span>
                        </div>
                    )}
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Transaction ID:</span>
                        <span className="font-mono text-xs">{transaction.id}</span>
                    </div>
                 </div>
                 <Button onClick={() => router.push('/')} variant="outline" className="w-full mt-4">
                    Visit {companyProfile?.name || 'our website'}
                </Button>
            </CardContent>
        </Card>
    </div>
  );
}
