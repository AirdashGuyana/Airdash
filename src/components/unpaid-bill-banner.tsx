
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
            <Alert variant="destructive" className="relative">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Outstanding Balance</AlertTitle>
                <AlertDescription>
                    You have one or more unpaid bills. Please visit the billing page to review and settle your account.
                </AlertDescription>
                <Button asChild size="sm" className="mt-2">
                    <Link href="/billing">Go to Billing</Link>
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-2 right-2 h-7 w-7"
                    onClick={handleDismiss}
                >
                    <X className="h-4 w-4" />
                    <span className="sr-only">Dismiss</span>
                </Button>
            </Alert>
        </div>
    );
}
