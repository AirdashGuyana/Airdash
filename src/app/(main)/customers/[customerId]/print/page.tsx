

'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Printer } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { format } from 'date-fns';

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

export default function PrintCustomerProfilePage() {
  const { customerId } = useParams();
  const firestore = useFirestore();
  const router = useRouter();

  const customerRef = useMemoFirebase(() => {
    if (!firestore || !customerId) return null;
    return doc(firestore, 'customers', customerId as string);
  }, [firestore, customerId]);

  const { data: customer, isLoading: isCustomerLoading } = useDoc<Customer>(customerRef);

  if (isCustomerLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="flex h-screen items-center justify-center p-4">
        <Card>
            <CardHeader><h1 className="text-xl font-semibold">Not Found</h1></CardHeader>
            <CardContent>
                <p>The customer could not be found.</p>
                <Button onClick={() => router.back()} variant="outline" className="mt-4">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
            </CardContent>
        </Card>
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
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Profile
                </Button>
            </div>
            
            <Card className="shadow-lg print:shadow-none print:border-none print:rounded-none">
                <CardHeader className="text-center space-y-4 pt-10">
                   <h1 className="text-3xl font-bold">{toTitleCase(customer.name)}</h1>
                   <p className="text-muted-foreground">Customer Portfolio</p>
                </CardHeader>
                <CardContent className="p-6 sm:p-8 space-y-8">
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                         <div className="md:col-span-1 space-y-4">
                            {customer.idImageUrlFront ? (
                                <div className="relative aspect-[16/9] w-full rounded-lg border shadow-md overflow-hidden">
                                   <Image src={customer.idImageUrlFront} alt="Customer ID Front" fill objectFit="cover" />
                                </div>
                            ) : (
                                <div className="aspect-[16/9] w-full flex items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                    <span>No ID Image (Front)</span>
                                </div>
                            )}
                             {customer.idImageUrlBack ? (
                                <div className="relative aspect-[16/9] w-full rounded-lg border shadow-md overflow-hidden">
                                   <Image src={customer.idImageUrlBack} alt="Customer ID Back" fill objectFit="cover" />
                                </div>
                            ) : (
                                <div className="aspect-[16/9] w-full flex items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                    <span>No ID Image (Back)</span>
                                </div>
                            )}
                         </div>
                         <div className="md:col-span-1 space-y-6">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-lg">Contact & Address</CardTitle>
                                </CardHeader>
                                <CardContent className="text-sm space-y-4">
                                     <div className="grid gap-1">
                                        <p className="font-medium text-muted-foreground">Account Number</p>
                                        <p>{customer.accountNumber}</p>
                                    </div>
                                     <div className="grid gap-1">
                                        <p className="font-medium text-muted-foreground">Contact Number</p>
                                        <p>{customer.phoneNumber || 'N/A'}</p>
                                    </div>
                                     <div className="grid gap-1">
                                        <p className="font-medium text-muted-foreground">Address</p>
                                        <p>{customer.address}</p>
                                    </div>
                                </CardContent>
                            </Card>
                             <Card>
                                <CardHeader>
                                    <CardTitle className="text-lg">Identification Details</CardTitle>
                                </CardHeader>
                                <CardContent className="text-sm space-y-4">
                                     <div className="grid grid-cols-2 gap-4">
                                        <div className="grid gap-1">
                                            <p className="font-medium text-muted-foreground">ID Type</p>
                                            <p>{customer.idType}</p>
                                        </div>
                                        <div className="grid gap-1">
                                            <p className="font-medium text-muted-foreground">ID Number</p>
                                            <p>{customer.idNumber}</p>
                                        </div>
                                     </div>
                                     <div className="grid gap-1">
                                        <p className="font-medium text-muted-foreground">TIN</p>
                                        <p>{customer.tin}</p>
                                    </div>
                                </CardContent>
                            </Card>
                         </div>
                     </div>
                     
                    <Separator />

                    <div>
                        <h3 className="text-lg font-semibold mb-3">SD Numbers</h3>
                        <div className="flex flex-wrap gap-2">
                            {customer.sdNumbers?.map(sd => (
                                <Badge key={sd} variant="secondary" className="text-base px-4 py-1">{sd}</Badge>
                            ))}
                             {(!customer.sdNumbers || customer.sdNumbers.length === 0) && (
                                <p className="text-sm text-muted-foreground">No SD numbers assigned.</p>
                            )}
                        </div>
                    </div>
                    
                    <div className="text-center text-xs text-muted-foreground pt-12">
                         <p>Generated on {format(new Date(), 'd MMM yyyy, h:mm a')}</p>
                         <p>Customer since {customer.createdAt ? format(new Date(customer.createdAt.seconds * 1000), 'd MMM yyyy, h:mm a') : 'N/A'}</p>
                    </div>
                </CardContent>
            </Card>
        </div>
    </div>
  );
}

    

    