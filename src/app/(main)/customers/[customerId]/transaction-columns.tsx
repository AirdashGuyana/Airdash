
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Transaction } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, MoreHorizontal, Image as ImageIcon, Printer } from 'lucide-react';
import { format, parse } from 'date-fns';
import Image from 'next/image';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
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
} from "@/components/ui/alert-dialog"
import { useFirestore, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { logActivity } from '@/lib/activity-log';

const DeleteTransactionMenuItem = ({ transaction }: { transaction: Transaction }) => {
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
    const transactionDocRef = doc(firestore, 'transactions', transaction.id);
    deleteDocumentNonBlocking(transactionDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Transaction',
      entityId: transaction.id,
      details: `Deleted transaction for ${transaction.customerName}`
    });

    toast({
        title: 'Transaction Deleted',
        description: `Successfully deleted transaction.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
          Delete
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this transaction record.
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

export const transactionColumns: ColumnDef<Transaction>[] = [
  {
    accessorKey: 'date',
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Date
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
        const dateStr = row.getValue('date') as string;
        try {
            let date: Date;
            if (dateStr.includes('.')) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }
            if(isNaN(date.getTime())) {
                 return <span>{dateStr}</span>;
            }
            return <span>{format(date, 'd MMMM yyyy')}</span>;
        } catch {
            return <span>{dateStr}</span>;
        }
    }
  },
  {
    accessorKey: 'total',
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className='justify-end w-full'
        >
          Total
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue('total'));
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(amount);

      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
   {
    accessorKey: 'amountDwt',
    header: 'Amount (DWT)',
    cell: ({ row }) => <div className="text-right">{row.getValue('amountDwt')}</div>,
  },
  {
    accessorKey: 'priceDwt',
    header: 'Price (DWT)',
     cell: ({ row }) => {
      const amount = parseFloat(row.getValue('priceDwt'));
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(amount);

      return <div className="text-right">{formatted}</div>;
    },
  },
  {
    accessorKey: 'district',
    header: 'District',
  },
  {
    accessorKey: 'receiptUrl',
    header: 'Receipt',
    cell: ({ row }) => {
      const receiptUrl = row.getValue('receiptUrl') as string | undefined;

      if (!receiptUrl) {
        return <span className="text-muted-foreground text-center block w-full">N/A</span>;
      }

      return (
        <div className="flex justify-center">
            <Dialog>
                <DialogTrigger asChild>
                    <Button variant="ghost" size="icon">
                        <ImageIcon className="h-4 w-4" />
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Receipt</DialogTitle>
                    </DialogHeader>
                    <div className="relative w-full aspect-[16/9] overflow-hidden rounded-md">
                    <Image src={receiptUrl} alt="Transaction Receipt" layout="fill" objectFit="contain" />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
      );
    },
  },
    {
    id: 'actions',
    cell: ({ row }) => {
      const transaction = row.original;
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
                <DropdownMenuItem onClick={() => router.push(`/transactions/${transaction.id}/edit`)}>
                  Edit
                </DropdownMenuItem>
                 <DropdownMenuItem onClick={() => router.push(`/transactions/${transaction.id}/print`)}>
                  <Printer className="mr-2 h-4 w-4" />
                  Print Receipt
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DeleteTransactionMenuItem transaction={transaction} />
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];
