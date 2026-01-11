'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { setDoc, doc } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { Switch } from '../ui/switch';
import { v4 as uuidv4 } from 'uuid';
import { logActivity } from '@/lib/activity-log';


const userFormSchema = z.object({
  username: z.string().min(2, { message: 'Username must be at least 2 characters.' }),
  email: z.string().email({ message: 'Please enter a valid email.' }),
  pin: z.string().length(4, { message: 'PIN must be exactly 4 digits.' }).regex(/^\d{4}$/, { message: 'PIN must be a 4-digit number.' }),
  isEnabled: z.boolean().default(true),
});

function AddUserForm({ onFinished }: { onFinished: () => void }) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const { user } = useUser();

  const form = useForm<z.infer<typeof userFormSchema>>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      username: '',
      email: '',
      pin: '',
      isEnabled: true,
    },
  });

  async function onSubmit(values: z.infer<typeof userFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    const userId = uuidv4();
    const userData = {
      id: userId,
      ...values,
      status: values.isEnabled ? 'ACTIVE' : 'DISABLED',
    };

    try {
        await setDoc(doc(firestore, 'users', userId), userData);
        
        logActivity({
          firestore,
          user,
          action: 'create',
          entityType: 'User',
          entityId: userId,
          details: `Created new user: ${values.username} (${values.email})`
        });

        toast({
            title: 'User Profile Added',
            description: `Successfully added ${values.username} with their PIN.`,
        });
        onFinished();
    } catch (error) {
        console.error("Error adding user profile:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not add user profile.',
        });
    } finally {
        setIsSubmitting(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="username"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Username</FormLabel>
              <FormControl>
                <Input placeholder="e.g. jane.doe" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type="email" placeholder="e.g. jane.doe@example.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="pin"
          render={({ field }) => (
            <FormItem>
              <FormLabel>4-Digit PIN</FormLabel>
              <FormControl>
                <Input type="text" maxLength={4} placeholder="e.g. 1234" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
            control={form.control}
            name="isEnabled"
            render={({ field }) => (
            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                <div className="space-y-0.5">
                <FormLabel>User Status</FormLabel>
                <p className="text-sm text-muted-foreground">
                    {field.value ? "User account is enabled." : "User account is disabled."}
                </p>
                </div>
                <FormControl>
                <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                />
                </FormControl>
            </FormItem>
            )}
        />
        <DialogFooter>
          <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save User Profile
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function AddUserDialog() {
  const [isFormOpen, setIsFormOpen] = useState(false);

  return (
    <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
      <DialogTrigger asChild>
        <Button className="w-full md:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Add User
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md w-full">
        <DialogHeader>
          <DialogTitle>Add New User Profile</DialogTitle>
          <DialogDescription>
            Create a new user profile with a 4-digit PIN for login.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <AddUserForm onFinished={() => setIsFormOpen(false)} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
