'use client';

import { ActivityLog } from '@/lib/types';
import { DataTable } from '@/components/data-table';
import { columns } from '@/components/logs/columns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';

export default function LogsPage() {
  const firestore = useFirestore();

  const logsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'activity_logs'), orderBy('timestamp', 'desc'));
  }, [firestore]);

  const { data: logs, isLoading } = useCollection<ActivityLog>(logsQuery);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Logs</CardTitle>
        <CardDescription>
          An audit trail of all administrative actions, ordered by the most recent.
        </CardDescription>
      </CardHeader>
      <CardContent>
         {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <DataTable columns={columns} data={logs || []} filterColumn="adminName" filterPlaceholder="Filter by admin..."/>
          )}
      </CardContent>
    </Card>
  );
}
