import { mockUsers } from '@/lib/mock-data';
import { User } from '@/lib/types';
import { DataTable } from '@/components/data-table';
import { columns } from '@/components/users/columns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

async function getUsers(): Promise<User[]> {
  // In a real app, you would fetch data from your API
  return mockUsers;
}

export default async function UsersPage() {
  const data = await getUsers();

  return (
    <Card>
      <CardHeader>
        <CardTitle>User Management</CardTitle>
        <CardDescription>
          View, create, and manage user accounts.
        </CardDescription>
      </CardHeader>
      <CardContent>
         <DataTable columns={columns} data={data} />
      </CardContent>
    </Card>
  );
}
