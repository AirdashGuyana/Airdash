
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Customer } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown } from 'lucide-react';
import Link from 'next/link';

type CustomerWithTotal = Customer & { monthlyTotal: number };

export const customerColumns: ColumnDef<CustomerWithTotal>[] = [
    {
    accessorKey: 'accountNumber',
    header: 'Account #',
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
        <Link href={`/customers/${customer.id}`} className="hover:underline font-medium">
          {row.getValue('name')}
        </Link>
      )
    }
  },
  {
    accessorKey: 'monthlyTotal',
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className="justify-end w-full"
        >
          Monthly Total
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue('monthlyTotal'));
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(amount);

      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
  {
    accessorKey: 'address',
    header: 'Address',
  },
  {
    accessorKey: 'tin',
    header: 'TIN',
  },
];
