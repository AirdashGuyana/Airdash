
'use client';

import { useMemo, useState, useEffect } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { BillingHistory } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

const SESSION_STORAGE_KEY = 'unpaidBillBannerDismissed';

export function UnpaidBillBanner() {
    const firestore = useFirestore();
    const [isVisible, setIsVisible] = useState(false);

    const unpaidBillsQuery = useMemoFirebase(
        () => firestore ? query(collection(firestore, 'billing_history'), where('status', '==', 'unpaid')) : null,
        [firestore]
    );

    const { data: unpaidBills, isLoading } = useCollection<BillingHistory>(unpaidBillsQuery);

    const hasUnpaidBills = useMemo(() => (unpaidBills?.length ?? 0) > 0, [unpaidBills]);

    useEffect(() => {
        const isDismissed = sessionStorage.getItem(SESSION_STORAGE_KEY);
        if (hasUnpaidBills && !isDismissed) {
            setIsVisible(true);
        } else {
            setIsVisible(false);
        }
    }, [hasUnpaidBills]);

    const handleDismiss = () => {
        sessionStorage.setItem(SESSION_STORAGE_KEY, 'true');
        setIsVisible(false);
    };

    if (!isVisible || isLoading) {
        return null;
    }

    return (
        <div className="px-4 sm:px-6">
            <Alert variant="destructive" className="relative flex items-center justify-between p-3">
                <div className="flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5" />
                    <div className="flex-1">
                        <AlertTitle className="mb-0">Outstanding Balance</AlertTitle>
                        <AlertDescription className="text-xs hidden sm:block">
                            You have unpaid bills. Please visit the billing page to settle your account.
                        </AlertDescription>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button asChild size="sm" className="h-8">
                        <Link href="/billing">Review Bills</Link>
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={handleDismiss}
                    >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Dismiss</span>
                    </Button>
                </div>
            </Alert>
        </div>
    );
}
