
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { User } from '@/lib/types';
import { Button } from '../ui/button';
import { ArrowUpDown, MoreHorizontal, User as UserIcon } from 'lucide-react';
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
import { doc, updateDoc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '../ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { logActivity } from '@/lib/activity-log';
import { Switch } from '../ui/switch';
import { cn } from '@/lib/utils';

const generateColorFromString = (str: string) => {
    if (!str) return 'bg-gray-200 text-gray-800';
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
        'bg-red-200 text-red-800 dark:bg-red-800 dark:text-red-200', 
        'bg-green-200 text-green-800 dark:bg-green-800 dark:text-green-200', 
        'bg-blue-200 text-blue-800 dark:bg-blue-800 dark:text-blue-200', 
        'bg-yellow-200 text-yellow-800 dark:bg-yellow-800 dark:text-yellow-200', 
        'bg-purple-200 text-purple-800 dark:bg-purple-800 dark:text-purple-200',
        'bg-pink-200 text-pink-800 dark:bg-pink-800 dark:text-pink-200',
        'bg-indigo-200 text-indigo-800 dark:bg-indigo-800 dark:text-indigo-200',
        'bg-teal-200 text-teal-800 dark:bg-teal-800 dark:text-teal-200',
    ];
    return colors[Math.abs(hash) % colors.length];
};

const ToggleStatusMenuItem = ({ userProfile }: { userProfile: User }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleToggle = async () => {
    if (!firestore) return;
    const userDocRef = doc(firestore, 'users', userProfile.id);
    const newStatus = !userProfile.isEnabled;
    try {
        await updateDoc(userDocRef, { isEnabled: newStatus });
        logActivity({
          firestore,
          user,
          action: 'toggle status',
          entityType: 'User',
          entityId: userProfile.id,
          details: `Set status for ${userProfile.username} to ${newStatus ? 'enabled' : 'disabled'}`
        });
        toast({ title: 'Status Updated', description: `${userProfile.username}'s status is now ${newStatus ? 'enabled' : 'disabled'}.` });
    } catch(e) {
        toast({ variant: 'destructive', title: 'Error', description: 'Failed to update user status.'})
    }
  };

  return (
    <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50" onClick={handleToggle}>
      <Switch checked={userProfile.isEnabled} className="mr-2 h-4 w-7" />
      <span>{userProfile.isEnabled ? 'Disable' : 'Enable'} User</span>
    </div>
  )
}

const DeleteUserMenuItem = ({ userId, userName }: { userId: string, userName: string }) => {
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
    const userDocRef = doc(firestore, 'users', userId);
    deleteDocumentNonBlocking(userDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'User',
      entityId: userId,
      details: `Deleted user: ${userName}`
    });

    toast({
        title: 'User Deleted',
        description: `Successfully deleted user profile for ${userName}.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
          Delete user
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the user profile
            for &quot;{userName}&quot; and remove their data from our servers.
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


export const columns: ColumnDef<User>[] = [
  {
    accessorKey: 'username',
    header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          >
            Username
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
    cell: ({ row }) => {
        const user = row.original;
        const colorClass = generateColorFromString(user.id);
        return (
            <div className="flex items-center gap-3">
                <Avatar>
                    <AvatarImage src={user.photoURL || undefined} alt={user.username} />
                    <AvatarFallback className={cn(colorClass, 'font-bold')}>
                        {user.username?.charAt(0).toUpperCase() || <UserIcon />}
                    </AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                    <span className="font-medium">{user.username}</span>
                    <span className="text-sm text-muted-foreground">{user.email}</span>
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'isEnabled',
    header: 'Status',
    cell: ({ row }) => {
        const isEnabled = row.getValue("isEnabled") as boolean;
        const status = isEnabled ? 'ACTIVE' : 'DISABLED';
        const variant = isEnabled ? 'secondary' : 'destructive';
        return <Badge variant={variant} className={isEnabled ? 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300' : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300'}>{status}</Badge>
    }
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const user = row.original;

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
                <ToggleStatusMenuItem userProfile={user} />
                <DropdownMenuItem
                onClick={() => navigator.clipboard.writeText(user.id)}
                >
                Copy user ID
                </DropdownMenuItem>
                <DropdownMenuItem disabled>Edit user</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DeleteUserMenuItem userId={user.id} userName={user.username} />
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];
