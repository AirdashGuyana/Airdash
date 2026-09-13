'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile, User as AppUser } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Printer } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format, isValid, parse } from 'date-fns';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { QRCode } from '@/components/qrcode';
import { cn } from '@/lib/utils';
import { toTitleCase } from '@/lib/utils';


function ReceiptCopy({ transaction, customer, companyProfile, copyType, url, preSigned, managerSignatureUrl }: { transaction: Transaction, customer: Customer, companyProfile: CompanyProfile | null, copyType: 'Customer' | 'Office', url: string | null, preSigned?: boolean, managerSignatureUrl?: string }) {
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
    
    const netDwt = transaction.amountDwt > 0 ? transaction.total / transaction.amountDwt : 0;
    const isColor = companyProfile?.receiptPrintColor ?? true;

    const qrUrl = url || (typeof window !== 'undefined' ? `${window.location.origin}/verify/receipt/${transaction.id}` : `/verify/receipt/${transaction.id}`);

    return (
         <Card className={cn(
            "print-receipt-card shadow-lg print:shadow-none print:border-none print:rounded-none break-inside-avoid",
            !isColor && "print-bw-card"
        )}>
            <CardHeader className="p-6 print:p-2">
                <div className="flex justify-between items-start gap-4 print:gap-2">
                    <div className="flex items-center gap-4">
                        {companyProfile?.logoUrl ? (
                            <div className="relative h-16 w-16 print:h-14 print:w-14 rounded-full overflow-hidden">
                              <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                            </div>
                        ) : null}
                        <div>
                            <h1 className={cn(
                                "text-2xl print:text-lg font-bold",
                                isColor && "text-primary"
                            )}>{companyProfile?.name || 'Adroit Admin'}</h1>
                            <p className="text-sm text-muted-foreground print:text-xs">Transaction Receipt</p>
                        </div>
                    </div>
                     <div className="text-right flex-shrink-0">
                        <h2 className="text-base font-semibold print:text-sm">{copyType} Copy</h2>
                        <p className="font-semibold text-sm print:text-xs">{formatDate(transaction.date)}</p>
                        <p className="text-xs text-muted-foreground print:text-[9px] break-all">ID: {transaction.id}</p>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6 pt-0 space-y-3 print:p-2 print:space-y-2">
                <Separator />
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm print:text-xs">
                     <div>
                        <h3 className="font-semibold mb-1 print:mb-0.5">Customer Details</h3>
                        <div className="space-y-0.5 text-muted-foreground">
                            <p className="font-medium text-foreground break-words">{toTitleCase(customer.name)}</p>
                            {customer.address && <p>{customer.address}, Guyana</p>}
                            {transaction.phoneNumber && <p>{transaction.phoneNumber}</p>}
                            <p>TIN: {customer.tin}</p>
                            <p>{customer.idType}: {customer.idNumber}</p>
                        </div>
                    </div>
                    <div>
                         <h3 className="font-semibold mb-1 print:mb-0.5">Transaction Info</h3>
                         <div className="space-y-0.5 text-muted-foreground">
                            <p>District: {transaction.district}</p>
                            <p>SD Number: {transaction.sdNumber}</p>
                            {transaction.location && <p>Location: {transaction.location}</p>}
                         </div>
                    </div>
                </div>
               
                <Separator />

                <div>
                    <h3 className="font-semibold text-sm mb-1 print:mb-0.5">Purchase Summary</h3>
                    <div className="flow-root text-sm print:text-xs">
                       <div className="border rounded-md">
                        {transaction.wetWeight && (
                            <div className="py-1 px-2 flex justify-between border-b">
                                <p>Wet Weight</p>
                                <p>{transaction.wetWeight.toFixed(2)}</p>
                            </div>
                        )}
                        {transaction.dryWeight && (
                            <div className="py-1 px-2 flex justify-between border-b">
                                <p>Dry Weight</p>
                                <p>{transaction.dryWeight.toFixed(2)}</p>
                            </div>
                        )}
                        {transaction.beforeSmelt && (
                            <div className="py-1 px-2 flex justify-between border-b">
                                <p>Before Smelt</p>
                                <p>{transaction.beforeSmelt.toFixed(2)}</p>
                            </div>
                        )}
                        <div className="py-1 px-2 flex justify-between border-y">
                            <p>Amount (DWT)</p>
                            <p>{transaction.amountDwt.toFixed(2)}</p>
                        </div>
                         <div className="py-1 px-2 flex justify-between border-b">
                            <p>Gross DWT</p>
                            <p>{formatCurrency(transaction.grossDwt)}</p>
                        </div>
                         <div className="py-1 px-2 flex justify-between border-b">
                            <p>Net DWT</p>
                            <p>{formatCurrency(netDwt)}</p>
                        </div>
                        {transaction.purity ? (
                            <div className="py-1 px-2 flex justify-between border-b">
                                <p>Purity</p>
                                <p>{transaction.purity}%</p>
                            </div>
                        ) : null}
                         <div className="py-1.5 px-2 flex justify-between bg-black text-primary-foreground font-bold print-total-row">
                            <p className="text-primary-foreground">Total</p>
                            <p className="text-primary-foreground">{formatCurrency(transaction.total)}</p>
                        </div>
                       </div>
                    </div>
                </div>

                 <Separator />

                <div>
                    <h3 className="font-semibold text-sm mb-1 print:mb-0.5">Tax Calculation</h3>
                    <div className="grid grid-cols-5 gap-x-2 gap-y-1 text-xs print:text-[10px]">
                         <div className="space-y-0.5">
                            <p className="text-muted-foreground">ER$</p>
                            <p className="font-medium">{formatCurrency(transaction.er)}</p>
                        </div>
                        <div className="space-y-0.5">
                            <p className="text-muted-foreground">US Rate</p>
                            <p className="font-medium">{formatCurrency(transaction.usRate)}</p>
                        </div>
                        <div className="space-y-0.5">
                            <p className="text-muted-foreground">G$</p>
                            <p className="font-medium">{formatCurrency(transaction.g)}</p>
                        </div>
                        <div className="space-y-0.5">
                            <p className="text-muted-foreground">R$ (5%)</p>
                            <p className="font-medium">{formatCurrency(transaction.r)}</p>
                        </div>
                         <div className="space-y-0.5">
                            <p className="text-muted-foreground">T$ (2.5%)</p>
                            <p className="font-medium">{formatCurrency(transaction.t)}</p>
                        </div>
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-8 pt-8 print:pt-4">
                    <div className="flex flex-col justify-end min-h-[48px] relative">
                        {managerSignatureUrl && (
                            <div className="absolute bottom-5 left-0 right-0 flex justify-center pointer-events-none">
                                <img src={managerSignatureUrl} alt="Manager Signature" className="h-14 max-w-[180px] object-contain print:h-12" />
                            </div>
                        )}
                        <div className="border-t border-foreground print:border-black pt-1 text-center text-xs">
                            <p className="font-medium">Managing Director</p>
                        </div>
                    </div>
                    <div className="flex flex-col justify-end min-h-[48px] relative">
                        {preSigned && customer.signatureDataUrl && (
                            <div className="absolute bottom-5 left-0 right-0 flex justify-center pointer-events-none">
                                <img src={customer.signatureDataUrl} alt="Customer Signature" className="h-14 max-w-[180px] object-contain print:h-12" />
                            </div>
                        )}
                        <div className="border-t border-foreground print:border-black pt-1 text-center text-xs">
                            <p className="font-medium">Received by</p>
                        </div>
                    </div>
                </div>
                
                 <div className="flex justify-end items-end gap-4 pt-2 print:pt-1">
                    {qrUrl && (
                        <div className="flex flex-col items-center">
                            <QRCode
                                url={qrUrl}
                                size={88}
                            />
                            <span className="text-[9px] text-muted-foreground print:text-[8px] mt-0.5 tracking-tight font-medium">Scan to Verify</span>
                        </div>
                    )}
                </div>

                <div className="text-center text-xs print:text-[9px] text-muted-foreground pt-2 space-y-0.5">
                    <p className="font-semibold">{companyProfile?.name}</p>
                    {companyProfile?.tin && <p>License No.: {companyProfile.tin}</p>}
                    <p>
                        {companyProfile?.email ? `Email: ${companyProfile.email}` : ''}
                        {companyProfile?.email && companyProfile.website ? ' | ' : ''}
                        {companyProfile?.website ? `Website: ${companyProfile.website}` : ''}
                    </p>
                    <p>{companyProfile?.phone}</p>
                </div>
                 <div className="flex w-full pt-1">
                    <div className="h-0.5 w-1/3 bg-red-500" />
                    <div className="h-0.5 w-1/3 bg-yellow-400" />
                    <div className="h-0.5 w-1/3 bg-green-500" />
                </div>
            </CardContent>
        </Card>
    );
}

export default function PrintReceiptPage() {
  const { transactionId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();
  const [preSigned, setPreSigned] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('pre-signed-receipts');
      return saved === 'true';
    }
    return false;
  });

  const handlePreSignedToggle = (checked: boolean) => {
    setPreSigned(checked);
    localStorage.setItem('pre-signed-receipts', String(checked));
  };
  
  const url = (typeof window !== 'undefined' && transactionId)
    ? `${window.location.origin}/verify/receipt/${transactionId as string}`
    : null;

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

  const { user } = useUser();
  const userDocRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<AppUser>(userDocRef);

  const isLoading = isTransactionLoading || isCustomerLoading || isProfileLoading || isUserLoading;
  const isColor = companyProfile?.receiptPrintColor ?? true;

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
  console.log("[PrintPage] Auth user:", user?.uid, "User profile:", userProfile);

  return (
    <div className={cn(
        "bg-gray-100 min-h-screen p-4 sm:p-8 print:p-0 print:bg-white",
        !isColor && "print-bw"
    )}>
        <style jsx global>{`
            @media print {
                .light, .dark {
                    --background: 0 0% 100% !important;
                    --foreground: 240 10% 3.9% !important;
                    --card: 0 0% 100% !important;
                    --card-foreground: 240 10% 3.9% !important;
                    --popover: 0 0% 100% !important;
                    --popover-foreground: 240 10% 3.9% !important;
                    --primary: 48 96% 50% !important;
                    --primary-foreground: 48 96% 10% !important;
                    --secondary: 240 4.8% 95.9% !important;
                    --secondary-foreground: 240 5.9% 10% !important;
                    --muted: 240 4.8% 95.9% !important;
                    --muted-foreground: 240 3.8% 46.1% !important;
                    --accent: 240 4.8% 95.9% !important;
                    --accent-foreground: 240 5.9% 10% !important;
                    --border: 240 5.9% 90% !important;
                    --input: 240 5.9% 90% !important;
                    color-scheme: light;
                }
                body {
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .no-print {
                    display: none !important;
                }
                .page-break {
                    page-break-after: always !important;
                }
                .print-receipt-card {
                    box-shadow: none !important;
                    border: none !important;
                }
                .print-total-row {
                    background-color: black !important;
                }
                .print-total-row > p {
                    color: white !important;
                }
            }
        `}</style>

        <div className="max-w-2xl mx-auto">
            <div className="no-print flex justify-between items-center mb-6 gap-4">
                 <Button onClick={() => router.back()} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>

                {customer?.signatureDataUrl ? (
                    <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-md">
                        <input 
                            type="checkbox" 
                            id="pre-signed" 
                            checked={preSigned} 
                            onChange={(e) => handlePreSignedToggle(e.target.checked)} 
                            className="h-4 w-4 rounded border-emerald-500/20 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                        />
                        <label htmlFor="pre-signed" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 select-none cursor-pointer">
                            Pre-sign Customer Signature
                        </label>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 bg-muted border px-3 py-1.5 rounded-md opacity-60">
                        <span className="text-xs font-semibold text-muted-foreground select-none">
                            No Customer Signature on File
                        </span>
                    </div>
                )}

                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print
                </Button>
            </div>
            
            <div className="space-y-0">
                <div className="page-break">
                    <ReceiptCopy transaction={transaction} customer={customer} companyProfile={companyProfile} copyType="Customer" url={url} preSigned={preSigned} managerSignatureUrl={userProfile?.signatureDataUrl} />
                </div>
                 <div>
                    <ReceiptCopy transaction={transaction} customer={customer} companyProfile={companyProfile} copyType="Office" url={url} preSigned={preSigned} managerSignatureUrl={userProfile?.signatureDataUrl} />
                </div>
            </div>
        </div>
    </div>
  );
}