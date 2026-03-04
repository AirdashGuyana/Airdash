
'use client';

import { ColumnDef } from '@tanstack/react-table';
import { User } from '@/lib/types';
import { Button } from '../ui/button';
import { ArrowUpDown, MoreHorizontal, User as UserIcon, ShieldAlert, ShieldCheck } from 'lucide-react';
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
import { cn, generateColorFromString } from '@/lib/utils';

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
    <DropdownMenuItem onClick={handleToggle} className="gap-2">
      <Switch checked={userProfile.isEnabled} className="h-4 w-7" />
      <span>{userProfile.isEnabled ? 'Disable' : 'Enable'} User</span>
    </DropdownMenuItem>
  )
}

const ToggleAdminMenuItem = ({ userProfile }: { userProfile: User }) => {
    const firestore = useFirestore();
    const { toast } = useToast();
    const { user } = useUser();
  
    const handleToggle = async () => {
      if (!firestore) return;
      const userDocRef = doc(firestore, 'users', userProfile.id);
      const newAdminStatus = !userProfile.isAdmin;
      try {
          await updateDoc(userDocRef, { isAdmin: newAdminStatus });
          logActivity({
            firestore,
            user,
            action: 'update',
            entityType: 'User',
            entityId: userProfile.id,
            details: `Set admin privileges for ${userProfile.username} to ${newAdminStatus ? 'enabled' : 'disabled'}`
          });
          toast({ title: 'Privileges Updated', description: `${userProfile.username} is ${newAdminStatus ? 'now' : 'no longer'} an administrator.` });
      } catch(e) {
          toast({ variant: 'destructive', title: 'Error', description: 'Failed to update user privileges.'})
      }
    };
  
    return (
      <DropdownMenuItem onClick={handleToggle} className="gap-2">
        <Switch checked={userProfile.isAdmin} className="h-4 w-7" />
        <span>Admin Access</span>
      </DropdownMenuItem>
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
                    <div className="flex items-center gap-2">
                        <span className="font-medium">{user.username}</span>
                        {user.isAdmin && (
                            <Badge variant="default" className="text-[10px] h-4 px-1.5 bg-primary text-primary-foreground font-bold">ADMIN</Badge>
                        )}
                    </div>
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
                <ToggleAdminMenuItem userProfile={user} />
                <DropdownMenuSeparator />
                <DropdownMenuItem
                onClick={() => navigator.clipboard.writeText(user.id)}
                >
                Copy user ID
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DeleteUserMenuItem userId={user.id} userName={user.username} />
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];
