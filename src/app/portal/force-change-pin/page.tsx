
'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { useFirestore } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';

const formSchema = z.object({
  newPin: z.string().min(4, { message: 'PIN must be at least 4 characters.' }).max(8, { message: 'PIN cannot be more than 8 characters.' }),
  confirmPin: z.string(),
}).refine((data) => data.newPin === data.confirmPin, {
    message: "PINs don't match",
    path: ["confirmPin"],
});

export default function ForceChangePinPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customerId, setCustomerId] = useState<string | null>(null);

  useEffect(() => {
      setCustomerId(sessionStorage.getItem('customerId'));
  }, []);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      newPin: '',
      confirmPin: '',
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!firestore || !customerId) {
        toast({ variant: 'destructive', title: 'Error', description: 'Session invalid. Please log in again.' });
        return;
    }
    setIsSubmitting(true);
    try {
        const customerRef = doc(firestore, 'customers', customerId);
        await updateDoc(customerRef, {
            portalPin: values.newPin,
            portalPinHasBeenChanged: true,
        });

        toast({ title: 'PIN Updated', description: 'Your new PIN has been set successfully.' });
        router.push('/portal/dashboard');

    } catch (error) {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not update your PIN.' });
    } finally {
        setIsSubmitting(false);
    }
  }

  if (!customerId) {
      return (
           <div className="flex h-screen w-screen items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
      )
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-4">
        <Card className="w-full max-w-sm">
            <CardHeader>
                <CardTitle className="text-2xl">Create a New PIN</CardTitle>
                <CardDescription>For your security, please create a new PIN for your account.</CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="newPin"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>New PIN</FormLabel>
                                <FormControl>
                                    <Input 
                                        type="password"
                                        placeholder="••••" {...field} 
                                    />
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="confirmPin"
                            render={({ field }) => (
                                <FormItem>
                                <FormLabel>Confirm New PIN</FormLabel>
                                <FormControl>
                                    <Input 
                                        type="password"
                                        placeholder="••••" {...field} 
                                    />
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        <Button type="submit" className="w-full" disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Set New PIN
                        </Button>
                    </form>
                </Form>
            </CardContent>
        </Card>
    </main>
  );
}
