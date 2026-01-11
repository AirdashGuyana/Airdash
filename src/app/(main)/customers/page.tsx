'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer } from '@/lib/types';
import { columns } from '@/components/customers/columns';
import { DataTable } from '@/components/data-table';
import { Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';

const AddCustomerDialog = dynamic(
  () => import('@/components/customers/add-customer-dialog').then(mod => mod.AddCustomerDialog),
  { 
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-md bg-muted animate-pulse" />
  }
);


export default function CustomersPage() {
  const { isUserLoading } = useUser();
  const firestore = useFirestore();

  const customersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'customers');
  }, [firestore]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const isLoading = isUserLoading || areCustomersLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Customers</h1>
          <p className="text-muted-foreground">View, manage, and add customers.</p>
        </div>
        <div className="w-full md:w-auto">
         <AddCustomerDialog />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Customer List</CardTitle>
          <CardDescription>A list of all customers in the system.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={customers || []}
              filterColumn="name"
              filterPlaceholder="Filter by name..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
