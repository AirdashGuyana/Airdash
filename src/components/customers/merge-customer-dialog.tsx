
'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Customer } from '@/lib/types';
import { useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { AlertTriangle } from 'lucide-react';

interface MergeCustomerDialogProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    primaryCustomer: Customer;
}

export function MergeCustomerDialog({ isOpen, onOpenChange, primaryCustomer }: MergeCustomerDialogProps) {
    const firestore = useFirestore();
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [isMerging, setIsMerging] = useState(false);
    
    // Query for all customers except the primary one
    const customersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'customers'), where('id', '!=', primaryCustomer.id));
    }, [firestore, primaryCustomer.id]);

    const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

    const handleMerge = async () => {
        // Merge logic will go here in the next step.
        console.log("Primary:", primaryCustomer.id, "Duplicate:", selectedCustomerId);
    };
    
    const selectedCustomer = customers?.find(c => c.id === selectedCustomerId);

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg w-full">
                <DialogHeader>
                <DialogTitle>Merge Customer</DialogTitle>
                <DialogDescription>
                    Select a duplicate customer to merge into <strong>{primaryCustomer.name}</strong>. Transactions will be moved and the duplicate will be deleted.
                </DialogDescription>
                </DialogHeader>

                <div className="py-4 space-y-4">
                    <div>
                        <label htmlFor="duplicate-customer" className="text-sm font-medium">Select Duplicate Customer</label>
                        {areCustomersLoading ? (
                            <div className="flex items-center gap-2 mt-1 text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                <span>Loading customers...</span>
                            </div>
                        ) : (
                            <select
                                id="duplicate-customer"
                                value={selectedCustomerId || ''}
                                onChange={(e) => setSelectedCustomerId(e.target.value)}
                                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm border p-2"
                            >
                                <option value="" disabled>Select a customer...</option>
                                {customers?.map(c => (
                                    <option key={c.id} value={c.id}>{c.name} ({c.idNumber})</option>
                                ))}
                            </select>
                        )}
                    </div>
                    {selectedCustomer && (
                        <Alert variant="destructive">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Merge Confirmation</AlertTitle>
                            <AlertDescription>
                                Are you sure you want to merge <strong>{selectedCustomer.name}</strong> into <strong>{primaryCustomer.name}</strong>? This action cannot be undone.
                            </AlertDescription>
                        </Alert>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleMerge} disabled={!selectedCustomerId || isMerging}>
                        {isMerging && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Confirm and Merge
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

