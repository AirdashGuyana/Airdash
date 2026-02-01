
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Business } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, MoreHorizontal, Receipt, Trash2, Edit } from 'lucide-react';
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useFirestore, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { logActivity } from '@/lib/activity-log';

const DeleteBusinessMenuItem = ({ business }: { business: Business }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleDelete = () => {
    if (!firestore || !user) return;
    const businessDocRef = doc(firestore, 'businesses', business.id);
    deleteDocumentNonBlocking(businessDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Business',
      entityId: business.id,
      details: `Deleted business: ${business.name}`
    });

    toast({
        title: 'Business Deleted',
        description: `Successfully deleted ${business.name}.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the business &quot;{business.name}&quot; and all associated data.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};


export const getBusinessColumns = (): ColumnDef<Business>[] => ([
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Business Name
        <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
  },
  {
    accessorKey: 'contactPerson',
    header: 'Contact Person',
  },
  {
    accessorKey: 'email',
    header: 'Email',
  },
  {
    accessorKey: 'purchaseDate',
    header: 'Purchase Date',
    cell: ({ row }) => {
        const date = row.original.purchaseDate?.toDate();
        return date ? format(date, 'd MMMM yyyy') : 'N/A';
    }
  },
   {
    accessorKey: 'licenseKey',
    header: 'License Key',
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.licenseKey}</span>
  },
    {
    id: 'actions',
    cell: ({ row }) => {
      const business = row.original;
      const router = useRouter();

      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                 <DropdownMenuItem onClick={() => router.push(`/master-management/${business.id}`)}>
                  <Edit className="mr-2 h-4 w-4" />
                  Manage Business & Invoices
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(`/master-management/${business.id}/receipt`)}>
                  <Receipt className="mr-2 h-4 w-4" />
                  View Purchase Receipt
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DeleteBusinessMenuItem business={business} />
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
]);
