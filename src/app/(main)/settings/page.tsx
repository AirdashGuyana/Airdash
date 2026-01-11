
'use client';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useFirestore, useUser, useMemoFirebase } from "@/firebase";
import { Loader2, Save } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { collection, query, where, getDocs, doc, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import type { User as AppUser } from "@/lib/types";
import { useCollection } from "@/firebase/firestore/use-collection";
import { Skeleton } from "@/components/ui/skeleton";

const updatePinSchema = z.object({
    currentPin: z.string().length(4, "Must be 4 digits").regex(/^\d{4}$/),
    newPin: z.string().length(4, "Must be 4 digits").regex(/^\d{4}$/),
    confirmPin: z.string().length(4, "Must be 4 digits").regex(/^\d{4}$/),
}).refine((data) => data.newPin === data.confirmPin, {
    message: "New PINs do not match.",
    path: ["confirmPin"],
});

export default function SettingsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Find the current user's profile document by their username
    const userQuery = useMemoFirebase(() => {
        if (!firestore || !user?.displayName) return null;
        return query(collection(firestore, "users"), where("username", "==", user.displayName));
    }, [firestore, user]);

    const { data: userData, isLoading: isAppUserLoading } = useCollection<AppUser>(userQuery);
    const appUser = userData?.[0];

    const form = useForm<z.infer<typeof updatePinSchema>>({
        resolver: zodResolver(updatePinSchema),
        defaultValues: {
            currentPin: "",
            newPin: "",
            confirmPin: "",
        },
    });

    async function onSubmit(values: z.infer<typeof updatePinSchema>) {
        if (!firestore || !appUser) {
            toast({ variant: "destructive", title: "Error", description: "Cannot update PIN. User data not found." });
            return;
        }

        if (values.currentPin !== appUser.pin) {
            form.setError("currentPin", { type: "manual", message: "Current PIN is incorrect." });
            return;
        }

        if (values.newPin === values.currentPin) {
            form.setError("newPin", { type: "manual", message: "New PIN cannot be the same as the old one." });
            return;
        }

        setIsSubmitting(true);
        try {
            const userDocRef = doc(firestore, 'users', appUser.id);
            await updateDoc(userDocRef, {
                pin: values.newPin
            });
            toast({ title: "PIN Updated", description: "Your PIN has been changed successfully." });
            form.reset();
        } catch (error) {
            console.error("PIN update failed:", error);
            toast({ variant: "destructive", title: "Update Failed", description: "Could not update your PIN." });
        } finally {
            setIsSubmitting(false);
        }
    }

    const isLoading = isUserLoading || isAppUserLoading;

    if (isLoading) {
        return (
            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <Skeleton className="h-8 w-40" />
                        <Skeleton className="h-4 w-64" />
                    </CardHeader>
                    <CardContent>
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full mt-4" />
                        <Skeleton className="h-10 w-full mt-4" />
                    </CardContent>
                    <CardFooter>
                        <Skeleton className="h-10 w-24" />
                    </CardFooter>
                </Card>
            </div>
        );
    }

    return (
        <div className="grid gap-6 md:grid-cols-2">
            <Card>
                <CardHeader>
                    <CardTitle>Application Access</CardTitle>
                    <CardDescription>All authenticated users have full access to manage the application.</CardDescription>
                </CardHeader>
                <CardContent>
                    <h3 className="font-semibold text-lg">Hello, {user?.displayName}</h3>
                    <p className="text-sm text-muted-foreground">You are currently logged in.</p>
                </CardContent>
            </Card>

            <Card>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <CardHeader>
                            <CardTitle>Update Your PIN</CardTitle>
                            <CardDescription>Change the 4-digit PIN you use to log in.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <FormField
                                control={form.control}
                                name="currentPin"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Current PIN</FormLabel>
                                        <FormControl>
                                            <Input type="password" inputMode="numeric" maxLength={4} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name="newPin"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>New PIN</FormLabel>
                                        <FormControl>
                                            <Input type="password" inputMode="numeric" maxLength={4} {...field} />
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
                                            <Input type="password" inputMode="numeric" maxLength={4} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </CardContent>
                        <CardFooter>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                Update PIN
                            </Button>
                        </CardFooter>
                    </form>
                </Form>
            </Card>
        </div>
    )
}
