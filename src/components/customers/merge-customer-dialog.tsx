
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
import { useState, useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, where, writeBatch, getDocs, doc } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '../ui/input';
import { ScrollArea } from '../ui/scroll-area';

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
    const [searchTerm, setSearchTerm] = useState('');
    
    // Query for all customers to be available for merging
    const customersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'customers'));
    }, [firestore]);

    const { data: allCustomers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

    const filteredCustomers = useMemo(() => {
        if (!allCustomers) return [];
        // Exclude the primary customer from the list of candidates
        let candidates = allCustomers.filter(c => c.id !== primaryCustomer.id);
        if (searchTerm) {
            candidates = candidates.filter(c => 
                c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (c.idNumber && c.idNumber.toLowerCase().includes(searchTerm.toLowerCase()))
            );
        }
        return candidates;
    }, [allCustomers, searchTerm, primaryCustomer.id]);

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
            const duplicateCustomer = allCustomers?.find(c => c.id === selectedCustomerId);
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

            // CRITICAL: Remove undefined fields before sending to Firestore
            Object.keys(updatedData).forEach(key => {
                if (updatedData[key as keyof typeof updatedData] === undefined) {
                    delete updatedData[key as keyof typeof updatedData];
                }
            });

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
            setSearchTerm('');

        } catch (error) {
            console.error("Error during merge:", error);
            toast({ variant: 'destructive', title: 'Merge Failed', description: (error as Error).message });
        } finally {
            setIsMerging(false);
        }
    };
    
    const selectedCustomer = allCustomers?.find(c => c.id === selectedCustomerId);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => {
            if (!open) {
                 setSelectedCustomerId(null); // Reset on close
                 setSearchTerm('');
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
                        <label htmlFor="duplicate-customer-search" className="text-sm font-medium">Search for Duplicate Customer</label>
                        <Input
                            id="duplicate-customer-search"
                            placeholder="Search by name or ID number..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="mt-1"
                        />
                    </div>
                    
                    <ScrollArea className="h-64 border rounded-md">
                        {areCustomersLoading ? (
                             <div className="flex items-center justify-center h-full text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                <span>Loading customers...</span>
                            </div>
                        ) : (
                            <div className="p-2">
                                {filteredCustomers.length === 0 ? (
                                    <p className="text-center text-sm text-muted-foreground py-4">No matching customers found.</p>
                                ) : (
                                    filteredCustomers.map(c => (
                                        <button
                                            key={c.id}
                                            onClick={() => setSelectedCustomerId(c.id)}
                                            className={`w-full text-left p-2 rounded-md ${selectedCustomerId === c.id ? 'bg-primary/10 text-primary' : 'hover:bg-muted'}`}
                                        >
                                            <p className="font-medium">{c.name}</p>
                                            <p className="text-xs text-muted-foreground">{c.idNumber || 'No ID'}</p>
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                    </ScrollArea>
                    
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
