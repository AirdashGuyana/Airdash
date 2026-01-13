
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Customer } from '@/lib/types';
import { Button } from '../ui/button';
import { ArrowUpDown, MoreHorizontal, Copy, Edit, Trash2, Eye, GitMerge, AlertTriangle } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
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
} from "@/components/ui/alert-dialog"
import { useFirestore, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { logActivity } from '@/lib/activity-log';
import { MergeCustomerDialog } from './merge-customer-dialog';
import { useState } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

const DeleteCustomerMenuItem = ({ customerId, customerName }: { customerId: string, customerName: string }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleDelete = () => {
    if (!firestore) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Firestore is not available.',
        });
        return;
    }
    const customerDocRef = doc(firestore, 'customers', customerId);
    deleteDocumentNonBlocking(customerDocRef);
    
    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Customer',
      entityId: customerId,
      details: `Deleted customer: ${customerName}`
    });

    toast({
        title: 'Customer Deleted',
        description: `Successfully deleted ${customerName}.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
           <Trash2 className="mr-2 h-4 w-4" />
          Delete customer
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the customer
            &quot;{customerName}&quot; and remove their data from our servers.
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


export const columns: ColumnDef<Customer & { duplicateReason?: string }>[] = [
    {
    accessorKey: 'accountNumber',
    header: 'Account #',
    cell: ({ row }) => {
        const accountNumber = row.getValue("accountNumber") as string | undefined;
        return accountNumber ? <span>{accountNumber}</span> : <span className="text-muted-foreground">N/A</span>;
    },
  },
  {
    accessorKey: 'name',
    header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Name
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
    },
    cell: ({ row }) => {
      const customer = row.original;
      return (
        <div className="flex items-center gap-2">
            {customer.duplicateReason && (
                 <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Potential Duplicate: {customer.duplicateReason}</p>
                        </TooltipContent>
                    </Tooltip>
                 </TooltipProvider>
            )}
            <Link href={`/customers/${customer.id}`} className="hover:underline font-medium text-primary">
                {toTitleCase(customer.name)}
            </Link>
        </div>
      )
    }
  },
  {
    accessorKey: 'address',
    header: 'Address',
    cell: ({ row }) => <div className="truncate max-w-xs">{row.getValue("address")}</div>
  },
  {
    accessorKey: 'idNumber',
    header: 'ID Number',
  },
  {
    accessorKey: 'tin',
    header: 'TIN',
  },
    {
    accessorKey: 'sdNumbers',
    header: 'SD#',
    cell: ({ row }) => {
        const sdNumbers = row.original.sdNumbers || [];
        return <div className="truncate max-w-xs">{sdNumbers.join(', ')}</div>;
    },
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const customer = row.original;
      const router = useRouter();
      const [isMergeDialogOpen, setIsMergeDialogOpen] = useState(false);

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
                <DropdownMenuItem asChild>
                    <Link href={`/customers/${customer.id}`}><Eye className="mr-2 h-4 w-4" />View details</Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(`/customers/${customer.id}/edit`)}>
                  <Edit className="mr-2 h-4 w-4" />Edit customer
                </DropdownMenuItem>
                <DropdownMenuItem
                    onClick={() => navigator.clipboard.writeText(customer.id)}
                    >
                    <Copy className="mr-2 h-4 w-4" />Copy customer ID
                </DropdownMenuItem>
                 <DropdownMenuItem onClick={() => setIsMergeDialogOpen(true)}>
                  <GitMerge className="mr-2 h-4 w-4" />Merge Customer
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DeleteCustomerMenuItem customerId={customer.id} customerName={customer.name} />
            </DropdownMenuContent>
            </DropdownMenu>
            <MergeCustomerDialog 
              isOpen={isMergeDialogOpen}
              onOpenChange={setIsMergeDialogOpen}
              primaryCustomer={customer}
            />
        </div>
      );
    },
  },
];
