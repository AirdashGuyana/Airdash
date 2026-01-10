
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Transaction } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, Image as ImageIcon } from 'lucide-react';
import { format } from 'date-fns';
import Image from 'next/image';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';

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
            // Attempt to parse ISO string or other common formats
            const date = new Date(dateStr);
            if(isNaN(date.getTime())) {
                 // Fallback for 'YYYY-MM-DD' which might be parsed as UTC midnight
                const parts = dateStr.split('-').map(p => parseInt(p, 10));
                const utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
                 return <span>{format(utcDate, 'PPP')}</span>;
            }
            return <span>{format(date, 'PPP')}</span>;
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
        return <span className="text-muted-foreground">N/A</span>;
      }

      return (
         <Dialog>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon">
                    <ImageIcon className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Receipt</DialogTitle>
                </DialogHeader>
                <div className="relative w-full aspect-[9/16] overflow-hidden rounded-md">
                   <Image src={receiptUrl} alt="Transaction Receipt" layout="fill" objectFit="contain" />
                </div>
            </DialogContent>
         </Dialog>
      );
    },
  },
];
