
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
import { Customer, Transaction } from '@/lib/types';
import { useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, where, writeBatch, getDocs, doc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';

interface MergeCustomerDialogProps {
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    primaryCustomer: Customer;
}

export function MergeCustomerDialog({ isOpen, onOpenChange, primaryCustomer }: MergeCustomerDialogProps) {
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [isMerging, setIsMerging] = useState(false);
    
    // Query for all customers except the primary one
    const customersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'customers'), where('id', '!=', primaryCustomer.id));
    }, [firestore, primaryCustomer.id]);

    const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

    const handleMerge = async () => {
        if (!firestore || !user || !selectedCustomerId) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not perform merge. Please try again.'});
            return;
        }

        setIsMerging(true);

        const primaryRef = doc(firestore, 'customers', primaryCustomer.id);
        const duplicateRef = doc(firestore, 'customers', selectedCustomerId);

        try {
            const batch = writeBatch(firestore);

            // 1. Get duplicate customer data
            const duplicateCustomer = customers?.find(c => c.id === selectedCustomerId);
            if (!duplicateCustomer) {
                throw new Error("Duplicate customer data not found.");
            }

            // 2. Re-assign transactions from duplicate to primary
            const transactionsQuery = query(collection(firestore, 'transactions'), where('customerId', '==', selectedCustomerId));
            const transactionSnapshot = await getDocs(transactionsQuery);
            transactionSnapshot.forEach(txDoc => {
                batch.update(txDoc.ref, { 
                    customerId: primaryCustomer.id,
                    customerName: primaryCustomer.name
                });
            });

            // 3. Merge fields (SD numbers, and backfill missing info)
            const primarySdNumbers = primaryCustomer.sdNumbers || [];
            const duplicateSdNumbers = duplicateCustomer.sdNumbers || [];
            const mergedSdNumbers = [...new Set([...primarySdNumbers, ...duplicateSdNumbers])];

            const updatedData: Partial<Customer> = {
                sdNumbers: mergedSdNumbers,
                // Backfill missing info on primary from duplicate
                phoneNumber: primaryCustomer.phoneNumber || duplicateCustomer.phoneNumber,
                address: primaryCustomer.address || duplicateCustomer.address,
                tin: primaryCustomer.tin || duplicateCustomer.tin,
                idImageUrlFront: primaryCustomer.idImageUrlFront || duplicateCustomer.idImageUrlFront,
                idImageUrlBack: primaryCustomer.idImageUrlBack || duplicateCustomer.idImageUrlBack,
            };
            batch.update(primaryRef, updatedData);

            // 4. Delete the duplicate customer
            batch.delete(duplicateRef);

            // 5. Commit the batch
            await batch.commit();
            
            // 6. Log the activity
            logActivity({
              firestore,
              user,
              action: 'update',
              entityType: 'Customer',
              entityId: primaryCustomer.id,
              details: `Merged duplicate customer ${duplicateCustomer.name} (${duplicateCustomer.id}) into ${primaryCustomer.name}.`
            });

            toast({ title: 'Merge Successful', description: `${duplicateCustomer.name} was merged into ${primaryCustomer.name}.` });
            onOpenChange(false);
            setSelectedCustomerId(null);

        } catch (error) {
            console.error("Error during merge:", error);
            toast({ variant: 'destructive', title: 'Merge Failed', description: (error as Error).message });
        } finally {
            setIsMerging(false);
        }
    };
    
    const selectedCustomer = customers?.find(c => c.id === selectedCustomerId);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => {
            if (!open) {
                 setSelectedCustomerId(null); // Reset on close
            }
            onOpenChange(open);
        }}>
            <DialogContent className="max-w-lg w-full">
                <DialogHeader>
                <DialogTitle>Merge Customer</DialogTitle>
                <DialogDescription>
                    Select a duplicate customer to merge into <strong>{primaryCustomer.name}</strong>. All transactions will be moved to the primary customer, and the duplicate will be deleted permanently.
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
                                    <option key={c.id} value={c.id}>{c.name} ({c.idNumber || 'No ID'})</option>
                                ))}
                            </select>
                        )}
                    </div>
                    {selectedCustomer && (
                        <Alert variant="destructive">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Warning: This action is permanent</AlertTitle>
                            <AlertDescription>
                                Are you sure you want to merge <strong>{selectedCustomer.name}</strong> into <strong>{primaryCustomer.name}</strong>? This cannot be undone.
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
