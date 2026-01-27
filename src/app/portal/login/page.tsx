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
import { useState, useEffect, useRef } from 'react';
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
  accountNumberPrefix: z.string().length(2, { message: "2 letters" }),
  accountNumberSuffix: z.string().min(1, { message: "Required" }),
  pin: z.string().min(4, { message: 'PIN is required.' }),
});

export default function CustomerLoginPage() {
  const router = useRouter();
  const { login, isLoading: isAuthLoading } = useCustomerAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const prefixRef = useRef<HTMLInputElement>(null);
  const suffixRef = useRef<HTMLInputElement>(null);


  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, 'company_profile', 'main') : null, [firestore]);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      accountNumberPrefix: '',
      accountNumberSuffix: '',
      pin: '',
    },
  });
  
  useEffect(() => {
    if (sessionStorage.getItem('customerId')) {
      router.replace('/portal/dashboard');
    }
  }, [router]);


  async function onSubmit(values: z.infer<typeof formSchema>) {
    const accountNumber = `${values.accountNumberPrefix.toUpperCase()}-${values.accountNumberSuffix}`;
    const customer = await login(accountNumber, values.pin);
    
    if (customer) {
        if (customer.portalPinHasBeenChanged === false) {
            router.push('/portal/force-change-pin');
        } else {
            router.push('/portal/dashboard');
        }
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
                <FormItem>
                    <FormLabel>Account Number</FormLabel>
                    <div className="flex items-center gap-2">
                        <FormField
                            control={form.control}
                            name="accountNumberPrefix"
                            render={({ field }) => (
                                <FormControl>
                                    <Input 
                                        ref={prefixRef}
                                        placeholder="XX"
                                        className="w-16 text-center"
                                        maxLength={2}
                                        {...field}
                                        onChange={(e) => {
                                            field.onChange(e);
                                            if (e.target.value.length === 2) {
                                                suffixRef.current?.focus();
                                            }
                                        }}
                                    />
                                </FormControl>
                            )}
                        />
                        <span className="font-bold text-muted-foreground">-</span>
                         <FormField
                            control={form.control}
                            name="accountNumberSuffix"
                            render={({ field }) => (
                                <FormControl>
                                    <Input 
                                        ref={suffixRef}
                                        placeholder="123456"
                                        className="flex-1"
                                        type="number"
                                        {...field}
                                    />
                                </FormControl>
                            )}
                        />
                    </div>
                    <FormMessage>
                        {form.formState.errors.accountNumberPrefix?.message || form.formState.errors.accountNumberSuffix?.message}
                    </FormMessage>
                </FormItem>

                <FormField
                control={form.control}
                name="pin"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>PIN</FormLabel>
                    <FormControl>
                        <Input 
                            type="password"
                            placeholder="Your PIN" {...field} 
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
            Use the Account Number and PIN provided by the administrator.
            </p>
        </CardFooter>
        </Card>
    </main>
  );
}
