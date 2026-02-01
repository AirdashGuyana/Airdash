'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Invoice } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, MoreHorizontal, Check, Printer, Trash2 } from 'lucide-react';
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
import { doc, updateDoc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { logActivity } from '@/lib/activity-log';
import { Badge } from '@/components/ui/badge';

const DeleteInvoiceMenuItem = ({ invoice }: { invoice: Invoice }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleDelete = () => {
    if (!firestore || !user) return;
    const invoiceDocRef = doc(firestore, `businesses/${invoice.businessId}/invoices`, invoice.id);
    deleteDocumentNonBlocking(invoiceDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Invoice',
      entityId: invoice.id,
      details: `Deleted invoice for business ID: ${invoice.businessId}`
    });

    toast({ title: 'Invoice Deleted' });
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
            This action cannot be undone. This will permanently delete this invoice.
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

const MarkAsPaidMenuItem = ({ invoice }: { invoice: Invoice }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleMarkAsPaid = async () => {
    if (!firestore || !user) return;
    const invoiceDocRef = doc(firestore, `businesses/${invoice.businessId}/invoices`, invoice.id);
    try {
        await updateDoc(invoiceDocRef, {
            status: 'paid',
            paidAt: new Date(),
        });
        logActivity({
          firestore,
          user,
          action: 'update',
          entityType: 'Invoice',
          entityId: invoice.id,
          details: `Marked invoice as paid for business ID: ${invoice.businessId}`
        });
        toast({ title: 'Invoice Paid', description: 'The invoice has been marked as paid.'});
    } catch (e) {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not update invoice status.'});
    }
  };

  return (
    <DropdownMenuItem onClick={handleMarkAsPaid} disabled={invoice.status === 'paid'}>
      <Check className="mr-2 h-4 w-4" />
      Mark as Paid
    </DropdownMenuItem>
  );
}


export const getInvoiceColumns = (): ColumnDef<Invoice>[] => ([
  {
    accessorKey: 'date',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}>
        Date
        <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => {
        const date = row.original.date?.toDate();
        return date ? format(date, 'd MMMM yyyy') : 'N/A';
    }
  },
  {
    accessorKey: 'description',
    header: 'Description',
  },
  {
    accessorKey: 'amount',
    header: () => <div className="text-right">Amount</div>,
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue('amount'));
      const formatted = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
  {
    accessorKey: 'status',
    header: () => <div className="text-center">Status</div>,
    cell: ({ row }) => {
        const status = row.original.status;
        return (
            <div className="text-center">
                <Badge variant={status === 'paid' ? 'secondary' : 'default'} className={status === 'paid' ? 'bg-green-100 text-green-800' : ''}>
                    {status}
                </Badge>
            </div>
        )
    }
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const invoice = row.original;
      const router = useRouter();

      return (
        <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" className="h-8 w-8 p-0"><span className="sr-only">Open menu</span><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => router.push(`/master-management/${invoice.businessId}/invoices/${invoice.id}/print`)}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Invoice
                  </DropdownMenuItem>
                  <MarkAsPaidMenuItem invoice={invoice} />
                  <DropdownMenuSeparator />
                  <DeleteInvoiceMenuItem invoice={invoice} />
              </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
]);
