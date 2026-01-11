'use client';

import { User } from '@/lib/types';
import { DataTable } from '@/components/data-table';
import { columns } from '@/components/users/columns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import dynamic from 'next/dynamic';

const AddUserDialog = dynamic(
  () => import('@/components/users/add-user-dialog').then(mod => mod.AddUserDialog),
  { 
    ssr: false,
    loading: () => <div className="h-10 w-28 rounded-md bg-muted animate-pulse" />
  }
);

export default function UsersPage() {
  const { isUserLoading } = useUser();
  const firestore = useFirestore();

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'));
  }, [firestore]);

  const { data: users, isLoading: areUsersLoading } = useCollection<User>(usersQuery);

  const isLoading = isUserLoading || areUsersLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">User Management</h1>
          <p className="text-muted-foreground">View, create, and manage user accounts.</p>
        </div>
        <div className="w-full md:w-auto">
         <AddUserDialog />
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>User List</CardTitle>
          <CardDescription>
            A list of all user accounts in the system.
          </CardDescription>
        </CardHeader>
        <CardContent>
           {isLoading ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <DataTable columns={columns} data={users || []} filterColumn="username" filterPlaceholder="Filter by username..."/>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
