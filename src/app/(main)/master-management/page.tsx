'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Business } from '@/lib/types';
import { Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Input } from '@/components/ui/input';
import { useState, useMemo } from 'react';
import { DataTable } from '@/components/data-table';
import { getBusinessColumns } from './columns';


const AddBusinessDialog = dynamic(
  () => import('@/components/master-management/add-business-dialog').then(mod => mod.AddBusinessDialog),
  { 
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-md bg-muted animate-pulse" />
  }
);

export default function MasterManagementPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const [searchTerm, setSearchTerm] = useState('');

  const businessesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'businesses'));
  }, [firestore]);

  const { data: businesses, isLoading: areBusinessesLoading } = useCollection<Business>(businessesQuery);
  const businessColumns = useMemo(() => getBusinessColumns(), []);
  
  const filteredBusinesses = useMemo(() => {
    const lowercasedFilter = searchTerm.toLowerCase();
    if (!lowercasedFilter) return businesses;
    
    return businesses?.filter(business => {
        return (
          business.name?.toLowerCase().includes(lowercasedFilter) ||
          business.contactPerson?.toLowerCase().includes(lowercasedFilter) ||
          business.email?.toLowerCase().includes(lowercasedFilter) ||
          business.licenseKey?.toLowerCase().includes(lowercasedFilter)
        );
      });
  }, [businesses, searchTerm]);


  const isLoading = isUserLoading || areBusinessesLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Master Management</h1>
          <p className="text-muted-foreground">Manage business clients who have purchased this system.</p>
        </div>
        <div className="w-full md:w-auto flex justify-end">
         <AddBusinessDialog />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Client Businesses</CardTitle>
          <CardDescription>A list of all client businesses and their license details.</CardDescription>
            <div className="pt-4">
                <Input
                    placeholder="Search by name, contact, email, or license..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="max-w-sm"
                />
            </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <DataTable columns={businessColumns} data={filteredBusinesses || []} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
