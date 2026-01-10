'use client';

import { ColumnDef } from '@tanstack/react-table';
import { ActivityLog } from '@/lib/types';
import { Button } from '../ui/button';
import { ArrowUpDown } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export const columns: ColumnDef<ActivityLog>[] = [
  {
    accessorKey: 'adminName',
    header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Admin
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
  },
  {
    accessorKey: 'action',
    header: 'Action',
  },
  {
    accessorKey: 'details',
    header: 'Details',
    cell: ({ row }) => {
        return row.getValue("details") || <span className="text-muted-foreground">N/A</span>
    }
  },
  {
    accessorKey: 'timestamp',
    header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Timestamp
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
    },
    cell: ({ row }) => {
        const date = new Date(row.getValue("timestamp"));
        return <div>{formatDistanceToNow(date, { addSuffix: true })}</div>
    }
  },
];
