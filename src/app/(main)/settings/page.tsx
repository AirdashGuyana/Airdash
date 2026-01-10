'use client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useUser } from "@/firebase";
import { Loader2 } from "lucide-react";

export default function SettingsPage() {
    const { isUserLoading } = useUser();

    if (isUserLoading) {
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
                <CardDescription>Manage application settings.</CardDescription>
            </CardHeader>
            <CardContent>
                <div>
                    <h3 className="font-semibold mb-2">Application Access</h3>
                    <p className="text-sm text-muted-foreground">All authenticated users have full access to manage the application.</p>
                    {/* More settings could go here */}
                </div>
            </CardContent>
        </Card>
    )
}
