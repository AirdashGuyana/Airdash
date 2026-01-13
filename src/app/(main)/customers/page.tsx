
'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, writeBatch, doc, getDocs, query, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer } from '@/lib/types';
import { columns } from '@/components/customers/columns';
import { DataTable } from '@/components/data-table';
import { Loader2, Wand2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/button';
import { useState, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';

const AddCustomerDialog = dynamic(
  () => import('@/components/customers/add-customer-dialog').then(mod => mod.AddCustomerDialog),
  { 
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-md bg-muted animate-pulse" />
  }
);


export default function CustomersPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isBackfilling, setIsBackfilling] = useState(false);

  const customersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'customers');
  }, [firestore]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const customersWithDuplicateInfo = useMemo(() => {
    if (!customers) return [];

    const nameMap = new Map<string, string[]>();
    const idNumberMap = new Map<string, string[]>();

    customers.forEach(customer => {
        // Name check (normalized)
        const normalizedName = customer.name.toLowerCase().trim();
        if (!nameMap.has(normalizedName)) nameMap.set(normalizedName, []);
        nameMap.get(normalizedName)!.push(customer.id);

        // ID Number check
        if (customer.idNumber) {
            const idNumber = customer.idNumber.trim();
            if (idNumber) {
              if (!idNumberMap.has(idNumber)) idNumberMap.set(idNumber, []);
              idNumberMap.get(idNumber)!.push(customer.id);
            }
        }
    });
    
    const duplicateIds = new Map<string, string>();

    nameMap.forEach((ids) => {
        if (ids.length > 1) ids.forEach(id => duplicateIds.set(id, 'Similar Name'));
    });
    idNumberMap.forEach((ids) => {
        if (ids.length > 1) ids.forEach(id => duplicateIds.set(id, 'Same ID Number'));
    });

    return customers.map(c => ({
        ...c,
        duplicateReason: duplicateIds.get(c.id)
    }));

  }, [customers]);

  const customersMissingAccountNumber = useMemo(() => {
    return customers?.filter(c => !c.accountNumber).length || 0;
  }, [customers]);
  
  const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : (names.length === 1 ? names[0].charAt(1).toUpperCase() : '');
    const uniqueId = Math.random().toString().slice(2, 8);
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };

  const handleBackfill = async () => {
    if (!firestore || !customers) return;
    
    const customersToUpdate = customers.filter(c => !c.accountNumber);
    if (customersToUpdate.length === 0) {
      toast({ title: 'No Action Needed', description: 'All customers already have an account number.' });
      return;
    }
    
    setIsBackfilling(true);
    const batch = writeBatch(firestore);

    customersToUpdate.forEach(customer => {
      const customerRef = doc(firestore, 'customers', customer.id);
      const newAccountNumber = generateAccountNumber(customer.name);
      batch.update(customerRef, { accountNumber: newAccountNumber });
    });

    try {
      await batch.commit();
      
      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Customer',
        entityId: 'batch',
        details: `Generated account numbers for ${customersToUpdate.length} customers.`
      });
      
      toast({ title: 'Success', description: `Generated account numbers for ${customersToUpdate.length} customers.` });
    } catch (error) {
      console.error("Error backfilling account numbers:", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not generate account numbers.' });
    } finally {
      setIsBackfilling(false);
    }
  };


  const isLoading = isUserLoading || areCustomersLoading;

  // Custom global filter function
  const globalFilterFn = (row: any, columnId: string, filterValue: string) => {
    const search = filterValue.toLowerCase();
    const rowValue = row.original;
    
    return (
      rowValue.name?.toLowerCase().includes(search) ||
      rowValue.accountNumber?.toLowerCase().includes(search) ||
      rowValue.idNumber?.toLowerCase().includes(search) ||
      rowValue.tin?.toLowerCase().includes(search) ||
      rowValue.address?.toLowerCase().includes(search) ||
      (rowValue.sdNumbers && rowValue.sdNumbers.some((sd: string) => sd.toLowerCase().includes(search)))
    );
  };
  
  const tableColumns = useMemo(() => columns.map(col => {
    if (col.id === 'name') { // Assuming 'name' is the accessorKey/id for the global search
        return { ...col, filterFn: globalFilterFn };
    }
    return col;
  }), []);


  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Customers</h1>
          <p className="text-muted-foreground">View, manage, and add customers.</p>
        </div>
        <div className="w-full md:w-auto flex flex-col-reverse sm:flex-row gap-2">
         {customersMissingAccountNumber > 0 && (
            <Button variant="outline" onClick={handleBackfill} disabled={isBackfilling || isLoading}>
              {isBackfilling ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="mr-2 h-4 w-4" />
              )}
              Generate Missing Account #s ({customersMissingAccountNumber})
            </Button>
          )}
         <AddCustomerDialog />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Customer List</CardTitle>
          <CardDescription>A list of all customers in the system. Potential duplicates are marked with a warning icon.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <DataTable
              columns={tableColumns}
              data={customersWithDuplicateInfo || []}
              globalFilter={true}
              filterPlaceholder="Search by name, ID, TIN, SD#, etc..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
