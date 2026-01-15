
'use client';

import { ActivityLog } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, Timestamp } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Input } from '@/components/ui/input';
import { useState, useMemo } from 'react';

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

const formatTimestamp = (timestamp: any): string => {
    if (!timestamp) return 'Invalid date';
    let date: Date;

    if (timestamp instanceof Timestamp) {
        date = timestamp.toDate();
    } else if (timestamp.seconds && typeof timestamp.seconds === 'number') {
        date = new Date(timestamp.seconds * 1000);
    }
     else if (typeof timestamp === 'string') {
        date = new Date(timestamp);
    } else {
        return 'Invalid date';
    }

    if (isNaN(date.getTime())) {
        return 'Invalid date';
    }

    return formatDistanceToNow(date, { addSuffix: true });
};

export default function LogsPage() {
  const firestore = useFirestore();
  const [searchTerm, setSearchTerm] = useState('');

  const logsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'activity_logs'), orderBy('timestamp', 'desc'));
  }, [firestore]);

  const { data: logs, isLoading } = useCollection<ActivityLog>(logsQuery);
  
  const filteredLogs = useMemo(() => {
    const lowercasedFilter = searchTerm.toLowerCase();
    if (!lowercasedFilter) return logs;
    
    return logs?.filter(log => {
        return (
          log.adminName?.toLowerCase().includes(lowercasedFilter) ||
          log.action?.toLowerCase().includes(lowercasedFilter) ||
          log.details?.toLowerCase().includes(lowercasedFilter) ||
          log.entityType?.toLowerCase().includes(lowercasedFilter)
        );
      });
  }, [logs, searchTerm]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Logs</CardTitle>
        <CardDescription>
          An audit trail of all administrative actions, ordered by the most recent.
        </CardDescription>
        <div className="pt-4">
            <Input
                placeholder="Filter by admin, action, details..."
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
             <>
                {filteredLogs && filteredLogs.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {filteredLogs.map(log => (
                            <Card key={log.id} className="flex flex-col">
                                <CardHeader>
                                    <CardTitle className="text-base">{toTitleCase(log.action)}</CardTitle>
                                    <CardDescription className="text-xs truncate">{log.entityType}: {log.entityId}</CardDescription>
                                </CardHeader>
                                <CardContent className="flex-grow">
                                    <p className="text-sm">{log.details || 'No additional details.'}</p>
                                </CardContent>
                                <CardFooter className="text-xs text-muted-foreground flex justify-between items-center mt-auto pt-4">
                                    <span>{log.adminName}</span>
                                    <span>{formatTimestamp(log.timestamp)}</span>
                                </CardFooter>
                            </Card>
                        ))}
                    </div>
                ) : (
                     <div className="text-center py-16 border-2 border-dashed rounded-lg">
                        <h3 className="text-xl font-semibold">No Logs Found</h3>
                        <p className="text-muted-foreground mt-2">Try adjusting your search or perform an action to see logs here.</p>
                    </div>
                )}
             </>
          )}
      </CardContent>
    </Card>
  );
}
