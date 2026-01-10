import { mockActivityLogs } from '@/lib/mock-data';
import { ActivityLog } from '@/lib/types';
import { DataTable } from '@/components/data-table';
import { columns } from '@/components/logs/columns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

async function getLogs(): Promise<ActivityLog[]> {
  // In a real app, you would fetch data from your API
  return mockActivityLogs;
}

export default async function LogsPage() {
  const data = await getLogs();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Logs</CardTitle>
        <CardDescription>
          An audit trail of all administrative actions.
        </CardDescription>
      </CardHeader>
      <CardContent>
         <DataTable columns={columns} data={data} filterColumn="adminName" filterPlaceholder="Filter by admin..."/>
      </CardContent>
    </Card>
  );
}
