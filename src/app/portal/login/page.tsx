'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { useFirestore, useMemoFirebase } from '@/firebase';
import { CompanyProfile } from '@/lib/types';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import Image from 'next/image';
import { useCustomerAuth } from '../customer-auth';

const formSchema = z.object({
  accountNumber: z.string().min(1, { message: 'Please enter your Account Number.' }),
  idNumber: z.string().min(1, { message: 'Please enter your ID Number.' }),
});

export default function CustomerLoginPage() {
  const router = useRouter();
  const { login, isLoading: isAuthLoading } = useCustomerAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, 'company_profile', 'main') : null, [firestore]);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      accountNumber: '',
      idNumber: '',
    },
  });
  
  useEffect(() => {
    // If user is already logged in (e.g. session restored), redirect
    if (sessionStorage.getItem('customerId')) {
      router.replace('/portal/dashboard');
    }
  }, [router]);


  async function onSubmit(values: z.infer<typeof formSchema>) {
    const success = await login(values.accountNumber, values.idNumber);
    if (success) {
      router.push('/portal/dashboard');
    }
  }
  
  if (isProfileLoading) {
    return (
        <div className="flex h-screen w-screen items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-4">
        <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
            <div className="flex justify-center items-center mb-4">
            {companyProfile?.logoUrl ? (
                <div className="relative h-20 w-20 rounded-full overflow-hidden">
                <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
                </div>
            ) : null}
            </div>
            <CardTitle className="text-2xl">{companyProfile?.name || 'Adroit Admin'}</CardTitle>
            <CardDescription>Welcome to the Customer Portal. Please sign in to view your account.</CardDescription>
        </CardHeader>
        <CardContent>
            <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                control={form.control}
                name="accountNumber"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Account Number</FormLabel>
                    <FormControl>
                        <Input 
                            placeholder="e.g. JD-123456" {...field} 
                        />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <FormField
                control={form.control}
                name="idNumber"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>ID Number</FormLabel>
                    <FormControl>
                        <Input 
                            placeholder="Your National ID Number" {...field} 
                        />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <Button type="submit" className="w-full" disabled={isAuthLoading}>
                {isAuthLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Sign In
                </Button>
            </form>
            </Form>
        </CardContent>
        <CardFooter>
            <p className="text-xs text-center text-muted-foreground w-full">
            Use the Account Number and ID Number associated with your profile.
            </p>
        </CardFooter>
        </Card>
    </main>
  );
}
