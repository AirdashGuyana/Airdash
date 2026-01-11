'use client';

import { User } from '@/lib/types';
import { DataTable } from '@/components/data-table';
import { columns } from '@/components/users/columns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';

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
    <Card>
      <CardHeader>
        <CardTitle>User Management</CardTitle>
        <CardDescription>
          View, create, and manage user accounts.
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
  );
}
