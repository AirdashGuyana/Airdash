
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Transaction } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, Printer } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export const customerTransactionColumns: ColumnDef<Transaction>[] = [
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
             if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }
            if(!isNaN(date.getTime())) {
                 return <span>{format(date, 'd MMMM yyyy, h:mm a')}</span>;
            }
            return <span>{dateStr}</span>;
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
    accessorKey: 'sdNumber',
    header: 'SD Number',
  },
  {
    accessorKey: 'district',
    header: 'District',
  },
  {
    id: 'actions',
    header: () => <div className="text-right">Actions</div>,
    cell: ({ row }) => {
      const transaction = row.original;

      return (
        <div className="flex justify-end">
             <Button asChild variant="outline" size="sm">
                <Link href={`/transactions/${transaction.id}/print`} target="_blank">
                    <Printer className="mr-2 h-4 w-4" />
                    Print
                </Link>
            </Button>
        </div>
      );
    },
  },
];
