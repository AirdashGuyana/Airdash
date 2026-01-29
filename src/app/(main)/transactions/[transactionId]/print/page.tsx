
'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Printer, Download } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format, isValid, parse } from 'date-fns';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { QRCode } from '@/components/qrcode';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';


const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\\w\\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};


function ReceiptCopy({ transaction, customer, companyProfile, copyType, url }: { transaction: Transaction, customer: Customer, companyProfile: CompanyProfile | null, copyType: 'Customer' | 'Office', url: string | null }) {
    const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'N/A';
        try {
            let date: Date;
            if (dateStr.includes('.')) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }
            if (!isValid(date)) {
                return dateStr;
            }
            return format(date, 'd MMMM yyyy');
        } catch (e) {
            return dateStr;
        }
    };
    
    return (
         <Card className="print-receipt-card shadow-lg print:shadow-none print:border-none print:rounded-none break-inside-avoid">
            <CardHeader className="p-6 print:p-4">
                <div className="flex justify-between items-start gap-4 print:gap-3">
                    <div className="flex items-center gap-4">
                        {companyProfile?.logoUrl ? (
                            <div className="relative h-20 w-20 rounded-full overflow-hidden">
                              <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                            </div>
                        ) : null}
                        <div>
                            <h1 className="text-2xl print:text-xl font-bold">{companyProfile?.name || 'Adroit Admin'}</h1>
                            <p className="text-sm text-muted-foreground print:text-xs">Transaction Receipt</p>
                        </div>
                    </div>
                     <div className="text-right flex-shrink-0">
                        <h2 className="text-base font-semibold print:text-sm">{copyType} Copy</h2>
                        <p className="font-semibold text-sm print:text-xs">{formatDate(transaction.date)}</p>
                        <p className="text-xs text-muted-foreground print:text-[10px] break-all">ID: {transaction.id}</p>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6 pt-0 space-y-4 print:p-4 print:space-y-3">
                <Separator />
                <div className="grid grid-cols-2 gap-4 text-sm print:text-xs">
                     <div>
                        <h3 className="font-semibold mb-1.5 print:mb-1">Customer Details</h3>
                        <div className="space-y-0.5 text-muted-foreground">
                            <p className="font-medium text-foreground">{toTitleCase(customer.name)}</p>
                            {customer.address && <p>{customer.address}</p>}
                            {transaction.phoneNumber && <p>{transaction.phoneNumber}</p>}
                            <p>TIN: {customer.tin}</p>
                            <p>{customer.idType}: {customer.idNumber}</p>
                        </div>
                    </div>
                    <div>
                         <h3 className="font-semibold mb-1.5 print:mb-1">Transaction Info</h3>
                         <div className="space-y-0.5 text-muted-foreground">
                            <p>District: {transaction.district}</p>
                            <p>SD Number: {transaction.sdNumber}</p>
                         </div>
                    </div>
                </div>
               
                <Separator />

                <div>
                    <h3 className="font-semibold text-sm mb-1.5 print:mb-1">Purchase Summary</h3>
                    <div className="flow-root text-sm print:text-xs">
                       <div className="border rounded-md">
                        {transaction.wetWeight && (
                            <div className="py-1.5 px-3 flex justify-between border-b">
                                <p>Wet Weight</p>
                                <p>{transaction.wetWeight.toFixed(2)}</p>
                            </div>
                        )}
                        {transaction.dryWeight && (
                            <div className="py-1.5 px-3 flex justify-between border-b">
                                <p>Dry Weight</p>
                                <p>{transaction.dryWeight.toFixed(2)}</p>
                            </div>
                        )}
                        {transaction.beforeSmelt && (
                            <div className="py-1.5 px-3 flex justify-between border-b">
                                <p>Before Smelt</p>
                                <p>{transaction.beforeSmelt.toFixed(2)}</p>
                            </div>
                        )}
                        <div className="py-1.5 px-3 flex justify-between border-y">
                            <p>Amount (DWT)</p>
                            <p>{transaction.amountDwt.toFixed(2)}</p>
                        </div>
                         <div className="py-1.5 px-3 flex justify-between border-b">
                            <p>Price (DWT)</p>
                            <p>{formatCurrency(transaction.priceDwt)}</p>
                        </div>
                        {transaction.purity ? (
                            <div className="py-1.5 px-3 flex justify-between border-b">
                                <p>Purity</p>
                                <p>{transaction.purity}%</p>
                            </div>
                        ) : null}
                         <div className="py-2 px-3 flex justify-between bg-black text-primary font-bold print-total-row">
                            <p>Total</p>
                            <p>{formatCurrency(transaction.total)}</p>
                        </div>
                       </div>
                    </div>
                </div>

                 <Separator />

                <div>
                    <h3 className="font-semibold text-sm mb-1.5 print:mb-1">Tax Calculation</h3>
                    <div className="grid grid-cols-5 gap-2 text-xs">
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
                            <p className="text-muted-foreground">R$</p>
                            <p className="font-medium">{formatCurrency(transaction.r)}</p>
                        </div>
                         <div className="space-y-0.5">
                            <p className="text-muted-foreground">T$</p>
                            <p className="font-medium">{formatCurrency(transaction.t)}</p>
                        </div>
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-8 pt-12 print:pt-8">
                    <div className="border-t border-foreground print:border-black pt-1 text-center text-xs">
                        <p className="font-medium">Managing Director</p>
                    </div>
                    <div className="border-t border-foreground print:border-black pt-1 text-center text-xs">
                        <p className="font-medium">Received by</p>
                    </div>
                </div>
                
                 <div className="flex justify-end items-end gap-4 pt-4 print:pt-2">
                    {url && (
                       <QRCode
                            url={url}
                            logoUrl={companyProfile?.logoUrl}
                            size={128}
                        />
                    )}
                </div>

                <div className="text-center text-xs print:text-[10px] text-muted-foreground pt-4 space-y-0.5">
                    <p className="font-semibold">{companyProfile?.name}</p>
                    {companyProfile?.tin && <p>TIN: {companyProfile.tin}</p>}
                    <p>
                        {companyProfile?.email ? `Email: ${companyProfile.email}` : ''}
                        {companyProfile?.email && companyProfile.website ? ' | ' : ''}
                        {companyProfile?.website ? `Website: ${companyProfile.website}` : ''}
                    </p>
                    <p>{companyProfile?.phone}</p>
                </div>
                 <div className="flex w-full pt-2">
                    <div className="h-1 w-1/3 bg-red-500" />
                    <div className="h-1 w-1/3 bg-yellow-400" />
                    <div className="h-1 w-1/3 bg-green-500" />
                </div>
            </CardContent>
        </Card>
    );
}

export default function PrintReceiptPage() {
  const { transactionId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);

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
    if (typeof window !== 'undefined' && transactionId) {
        setUrl(`${window.location.origin}/verify/receipt/${transactionId as string}`);
    }
  }, [transactionId]);

  const isLoading = isTransactionLoading || isCustomerLoading || isProfileLoading;
  
  const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  const formatDate = (dateStr: string) => {
      if (!dateStr) return 'N/A';
      try {
          let date: Date;
          if (dateStr.includes('.')) {
              date = parse(dateStr, 'dd.MM.yyyy', new Date());
          } else {
              date = new Date(dateStr);
          }
          if (!isValid(date)) {
              return dateStr;
          }
          return format(date, 'd MMMM yyyy');
      } catch (e) {
          return dateStr;
      }
  };

  const handleDownloadPdf = () => {
    if (!transaction || !customer || !companyProfile) return;

    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(20);
    doc.text(companyProfile.name, 105, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.text('Transaction Receipt', 105, 28, { align: 'center' });
    doc.setFontSize(10);
    doc.text(`Date: ${formatDate(transaction.date)}`, 14, 40);
    doc.text(`Transaction ID: ${transaction.id}`, 14, 45, { charSpace: -0.5, maxWidth: 180 });

    doc.text(`Customer: ${toTitleCase(customer.name)}`, 14, 55);
    doc.text(`ID: ${customer.idNumber} (${customer.idType})`, 14, 60);
    if(customer.tin) doc.text(`TIN: ${customer.tin}`, 14, 65);

    // Items table
    autoTable(doc, {
      startY: 75,
      head: [['Description', 'Value']],
      body: [
        ['Amount (DWT)', transaction.amountDwt.toFixed(2)],
        ['Price (DWT)', formatCurrency(transaction.priceDwt)],
        ...(transaction.purity ? [['Purity', `${transaction.purity}%`]] : []),
        ['Total', { content: formatCurrency(transaction.total), styles: { fontStyle: 'bold' } }],
      ],
      theme: 'striped',
      headStyles: { fillColor: [40, 40, 40] }
    });

    const finalY = (doc as any).lastAutoTable.finalY;

    // Tax table
    doc.text('Tax Calculation', 14, finalY + 10);
    autoTable(doc, {
        startY: finalY + 15,
        body: [
            ['ER$', formatCurrency(transaction.er)],
            ['US Rate', formatCurrency(transaction.usRate)],
            ['G$', formatCurrency(transaction.g)],
            ['R$', formatCurrency(transaction.r)],
            ['T$', formatCurrency(transaction.t)],
        ],
        theme: 'plain',
        columnStyles: { 0: { fontStyle: 'bold' } },
    });
    
    const finalFinalY = (doc as any).lastAutoTable.finalY;
    
    doc.setFontSize(8);
    doc.text('Signatures', 14, finalFinalY + 20);
    doc.line(14, finalFinalY + 25, 74, finalFinalY + 25); // Line for MD
    doc.text('Managing Director', 32, finalFinalY + 30);
    doc.line(136, finalFinalY + 25, 196, finalFinalY + 25); // Line for Receiver
    doc.text('Received by', 158, finalFinalY + 30);


    doc.save(`Receipt-${transaction.id}.pdf`);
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
  
  return (
    <div className="bg-gray-100 min-h-screen p-4 sm:p-8 print:p-0 print:bg-white">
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
                    color: hsl(var(--primary)) !important;
                }
            }
        `}</style>

        <div className="max-w-2xl mx-auto">
            <div className="no-print flex justify-between items-center mb-6 gap-4">
                 <Button onClick={() => router.back()} variant="outline">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <div className="flex items-center gap-2">
                    <Button onClick={() => window.print()}>
                        <Printer className="mr-2 h-4 w-4" />
                        Print
                    </Button>
                    <Button variant="secondary" onClick={handleDownloadPdf}>
                        <Download className="mr-2 h-4 w-4" />
                        Download PDF
                    </Button>
                </div>
            </div>
            
            <div className="space-y-0">
                <div className="page-break">
                    <ReceiptCopy transaction={transaction} customer={customer} companyProfile={companyProfile} copyType="Customer" url={url} />
                </div>
                 <div>
                    <ReceiptCopy transaction={transaction} customer={customer} companyProfile={companyProfile} copyType="Office" url={url} />
                </div>
            </div>
        </div>
    </div>
  );
}
    
