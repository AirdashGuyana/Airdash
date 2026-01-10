'use client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useDoc, useFirestore, useMemoFirebase, useUser } from "@/firebase";
import { AdminRole } from "@/lib/types";
import { doc } from "firebase/firestore";
import { Loader2, Lock } from "lucide-react";

export default function SettingsPage() {
    const { user: firebaseUser, isUserLoading } = useUser();
    const firestore = useFirestore();

    const adminRoleDocRef = useMemoFirebase(() => {
        if (!firestore || !firebaseUser) return null;
        return doc(firestore, 'roles_admin', firebaseUser.uid);
    }, [firestore, firebaseUser]);

    const { data: adminRole, isLoading: isAdminRoleLoading } = useDoc<AdminRole>(adminRoleDocRef);

    if (isUserLoading || isAdminRoleLoading) {
        return (
            <div className="flex items-center justify-center p-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        );
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>Settings</CardTitle>
                <CardDescription>Manage application settings. Access is restricted.</CardDescription>
            </CardHeader>
            <CardContent>
                {adminRole ? (
                    <div>
                        <h3 className="font-semibold mb-2">Administrator Access</h3>
                        <p className="text-sm text-muted-foreground">You have full access to all settings because you are an administrator.</p>
                        {/* More admin settings could go here */}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center text-center p-8 border-2 border-dashed rounded-lg">
                        <Lock className="h-12 w-12 text-muted-foreground mb-4" />
                        <h3 className="font-semibold text-lg">Access Denied</h3>
                        <p className="text-sm text-muted-foreground">You do not have permission to view this page. Please contact an administrator.</p>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
