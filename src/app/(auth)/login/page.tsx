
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
import { useAuth, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { signInAnonymously, updateProfile, User as FirebaseUser } from 'firebase/auth';
import { collection, query, where, getDocs, limit, doc } from 'firebase/firestore';
import { User as AppUser, CompanyProfile } from '@/lib/types';
import { logActivity } from '@/lib/activity-log';
import { useDoc } from '@/firebase/firestore/use-doc';
import Image from 'next/image';

const formSchema = z.object({
  pin: z.string().length(4, { message: 'PIN must be exactly 4 digits.' }).regex(/^\d+$/, { message: 'PIN must contain only numbers.' }),
});

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pin: '',
    },
  });

  useEffect(() => {
    if (!isUserLoading && user) {
      router.push('/dashboard');
    }
  }, [user, isUserLoading, router]);

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    if (!firestore || !auth) {
        toast({ variant: 'destructive', title: 'Error', description: 'System not ready. Please try again.' });
        setIsLoading(false);
        return;
    }
    
    try {
        const usersRef = collection(firestore, 'users');
        const q = query(usersRef, where('pin', '==', values.pin), where('isEnabled', '==', true), limit(1));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            toast({ variant: 'destructive', title: 'Login Failed', description: 'Invalid PIN or user is disabled.' });
            setIsLoading(false);
            return;
        }

        const userDoc = querySnapshot.docs[0];
        const userData = userDoc.data() as AppUser;

        const userCredential = await signInAnonymously(auth);
        
        if (userCredential.user) {
            await updateProfile(userCredential.user, {
                displayName: userData.username,
            });
            
            // Pass the user object directly since the hook's user might not be updated yet
            logActivity({
              firestore,
              user: userCredential.user,
              action: 'login',
              entityType: 'User',
              entityId: userData.id,
              details: `User ${userData.username} logged in.`
            });
        }
        
        toast({ title: 'Login Successful', description: `Welcome back, ${userData.username}!` });

    } catch (error) {
        console.error("Login failed:", error);
        toast({
            variant: 'destructive',
            title: 'Login Failed',
            description: (error as Error).message || 'An unexpected error occurred.',
        });
    } finally {
        setIsLoading(false);
    }
  }

  if (isUserLoading || user || isProfileLoading) {
    return (
        <div className="flex h-screen w-screen items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin" />
        </div>
    );
  }

  return (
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
        <CardDescription>Enter your 4-digit PIN to access the dashboard.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="pin"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>PIN</FormLabel>
                  <FormControl>
                    <Input 
                        type="password" 
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="••••" {...field} 
                        className="text-center text-2xl tracking-[1.5rem]"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Sign In
            </Button>
          </form>
        </Form>
      </CardContent>
       <CardFooter>
        <p className="text-xs text-center text-muted-foreground w-full">
          Use your assigned 4-digit PIN to log in.
        </p>
      </CardFooter>
    </Card>
  );
}
