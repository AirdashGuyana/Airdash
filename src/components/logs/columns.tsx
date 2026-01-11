
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { ActivityLog } from '@/lib/types';
import { Button } from '../ui/button';
import { ArrowUpDown } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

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
        const timestamp = row.getValue("timestamp") as Timestamp | string;
        let date: Date;

        if (timestamp instanceof Timestamp) {
            date = timestamp.toDate();
        } else if (typeof timestamp === 'string') {
            date = new Date(timestamp);
        } else {
            return <div>Invalid date</div>;
        }

        if (isNaN(date.getTime())) {
            return <div>Invalid date</div>;
        }

        return <div>{formatDistanceToNow(date, { addSuffix: true })}</div>
    }
  },
];
