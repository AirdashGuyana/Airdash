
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
import { signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { CompanyProfile } from '@/lib/types';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc, getDoc } from 'firebase/firestore';
import Image from 'next/image';

const formSchema = z.object({
  email: z.string().email({ message: "Please enter a valid email." }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters.' }),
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
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    if (!isUserLoading && user) {
      router.push('/dashboard');
    }
  }, [user, isUserLoading, router]);

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    if (!auth || !firestore) {
        toast({ variant: 'destructive', title: 'Error', description: 'System not ready. Please try again.' });
        setIsLoading(false);
        return;
    }
    
    try {
        const userCredential = await signInWithEmailAndPassword(auth, values.email, values.password);
        
        let finalDisplayName = userCredential.user.displayName;

        // If user has no display name, try to set it from the Firestore profile
        if (!finalDisplayName) {
          try {
            const userDocRef = doc(firestore, 'users', userCredential.user.uid);
            const userDoc = await getDoc(userDocRef);
            if (userDoc.exists()) {
              const username = userDoc.data().username;
              if (username) {
                await updateProfile(userCredential.user, { displayName: username });
                finalDisplayName = username;
              }
            }
          } catch (syncError) {
            console.error("Failed to sync user profile:", syncError);
            // Don't block login if sync fails, just log it.
          }
        }

        toast({ title: 'Login Successful', description: `Welcome back, ${finalDisplayName || userCredential.user.email}!` });
        // The useEffect will handle the redirect to /dashboard
    } catch (error: any) {
        console.error("Login failed:", error);
        
        let description = 'Invalid email or password. Please try again.';
        if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
            description = 'Invalid email or password. Please try again.';
        }
        
        toast({
            variant: 'destructive',
            title: 'Login Failed',
            description: description,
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
        <CardDescription>Enter your email and password to access the dashboard.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
             <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input 
                        type="email" 
                        placeholder="you@example.com" {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input 
                        type="password"
                        placeholder="••••••••" {...field} 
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
          Use your email and assigned password to log in.
        </p>
      </CardFooter>
    </Card>
  );
}
