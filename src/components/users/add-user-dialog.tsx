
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
import { Loader2, Plus, Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { setDoc, doc, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import Image from 'next/image';
import { logActivity } from '@/lib/activity-log';
import { IdCaptureDialog } from '../customers/id-capture-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Switch } from '../ui/switch';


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
  const auth = useAuth();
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
    if (!firestore || !auth) {
      toast({ variant: 'destructive', title: 'Error', description: 'System is not ready.' });
      return;
    }
    setIsSubmitting(true);
    
    // This is an implementation detail to meet Firebase's password length requirement
    // while allowing users to use a 4-digit PIN.
    const compositePassword = values.pin + values.pin;

    try {
        // Step 1: Create user in Firebase Auth
        const userCredential = await createUserWithEmailAndPassword(auth, values.email, compositePassword);

        // Step 2: Create user document in Firestore, using the UID from Auth
        const userId = userCredential.user.uid;
        const userData = {
          id: userId,
          username: values.username,
          email: values.email,
          pin: values.pin, // Store the raw 4-digit PIN for recovery/update purposes
          isEnabled: values.isEnabled,
        };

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
            title: 'User Added',
            description: `Successfully added ${values.username}.`,
        });
        onFinished();
    } catch (error: any) {
        console.error("Error adding user:", error);
        let description = 'Could not add user.';
        if (error.code === 'auth/email-already-in-use') {
            description = 'This email address is already in use by another account.';
        } else if (error.message) {
            description = error.message;
        }

        toast({
            variant: 'destructive',
            title: 'Error',
            description: description,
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
