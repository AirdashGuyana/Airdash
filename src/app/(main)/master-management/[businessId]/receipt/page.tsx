'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Business, LandingPageSettings } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Printer } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format } from 'date-fns';
import Image from 'next/image';

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

export default function PrintBusinessReceiptPage() {
  const { businessId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();

  const businessRef = useMemoFirebase(() => {
    if (!firestore || !businessId) return null;
    return doc(firestore, 'businesses', businessId as string);
  }, [firestore, businessId]);

  const { data: business, isLoading: isBusinessLoading } = useDoc<Business>(businessRef);
  
  const landingPageSettingsRef = useMemoFirebase(() => firestore ? doc(firestore, 'landing_page_settings', 'main') : null, [firestore]);
  const { data: landingPageSettings, isLoading: isSettingsLoading } = useDoc<LandingPageSettings>(landingPageSettingsRef);

  const isLoading = isBusinessLoading || isSettingsLoading;

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!business) {
    return (
      <div className="flex h-screen items-center justify-center p-4">
        <Card>
            <CardHeader><h1 className="text-xl font-semibold">Not Found</h1></CardHeader>
            <CardContent>
                <p>The business could not be found.</p>
                <Button onClick={() => router.back()} variant="outline" className="mt-4">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
            </CardContent>
        </Card>
      </div>
    );
  }

  const purchaseDate = business.purchaseDate?.toDate();
  const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

  const devName = landingPageSettings?.developerName || 'Airdash';
  const devAddress = "Airdash Data Center, 29 Railway line Lusignan, East Coast Demerara, Guyana";
  const devEmail = landingPageSettings?.developerEmail || 'developer@airdash.store';
  const devPhone = landingPageSettings?.developerPhone || '5927013771';
  const devLogo = landingPageSettings?.developerLogoUrl;

  return (
    <div className="bg-muted/40 min-h-screen p-4 sm:p-8 print:p-0 print:bg-white">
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
                body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                .no-print { display: none; }
                @page { size: letter; margin: 0.75in; }
            }
        `}</style>

        <div className="max-w-4xl mx-auto">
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
                <CardHeader className="p-8 border-b">
                    <div className="flex justify-between items-start">
                        <div className="flex items-center gap-4">
                            {devLogo && (
                                <Image src={devLogo} alt="Developer Logo" width={80} height={80} className="rounded-full" />
                            )}
                            <div>
                                <h1 className="text-3xl font-bold">{devName}</h1>
                                <p className="text-muted-foreground">{devAddress}</p>
                                <p className="text-muted-foreground">{devEmail} | {devPhone}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <h2 className="text-4xl font-bold text-muted-foreground">INVOICE</h2>
                            <p className="font-mono text-sm"># {business.id.substring(0, 7)}</p>
                            <p>Date: {purchaseDate ? format(purchaseDate, 'd MMMM yyyy') : 'N/A'}</p>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                     <div className="grid grid-cols-2">
                        <div>
                            <h3 className="font-semibold text-lg mb-2">BILL TO</h3>
                            <p className="font-bold">{business.name}</p>
                            <p>{business.contactPerson}</p>
                            <p>{business.address}, Guyana</p>
                            <p>{business.email}</p>
                            <p>{business.phone}</p>
                        </div>
                     </div>
                     
                    <div className="w-full overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-muted">
                                    <th className="p-4 font-semibold">Description</th>
                                    <th className="p-4 font-semibold text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr className="border-b">
                                    <td className="p-4">
                                        <p className="font-medium">Gold Trading Management System - License</p>
                                        <p className="text-sm text-muted-foreground">Version: {business.systemVersion}</p>
                                        <p className="text-sm text-muted-foreground font-mono">License Key: {business.licenseKey}</p>
                                    </td>
                                    <td className="p-4 text-right">{formatCurrency(business.amountPaid)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <div className="flex justify-end">
                        <div className="w-full max-w-sm space-y-4">
                             <div className="flex justify-between items-center text-xl font-bold">
                                <span>Total</span>
                                <span>{formatCurrency(business.amountPaid)}</span>
                             </div>
                        </div>
                    </div>

                    {business.receiptNotes && (
                        <div>
                             <h3 className="font-semibold text-lg mb-2">Notes</h3>
                             <p className="text-muted-foreground text-sm">{business.receiptNotes}</p>
                        </div>
                    )}
                    
                    <div className="text-center text-xs text-muted-foreground pt-12">
                         <p>Thank you for your business!</p>
                         <p>This is an official receipt of purchase.</p>
                    </div>
                </CardContent>
            </Card>
        </div>
    </div>
  );
}