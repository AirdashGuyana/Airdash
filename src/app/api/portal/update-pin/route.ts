import { NextRequest, NextResponse } from 'next/server';
import {
    initializeApp as adminInitApp,
    getApps as adminGetApps,
    cert,
    applicationDefault,
} from 'firebase-admin/app';
import { getFirestore as adminGetFirestore } from 'firebase-admin/firestore';

function getAdminFirestore() {
    if (!adminGetApps().length) {
        const sa = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        if (sa) {
            adminInitApp({ credential: cert(JSON.parse(sa)) });
        } else {
            adminInitApp({
                credential: applicationDefault(),
                projectId: process.env.FIREBASE_PROJECT_ID || 'studio-1834361780-ca9f5',
            });
        }
    }
    return adminGetFirestore();
}

// POST /api/portal/update-pin
// Body: { customerId: string, newPin: string }
export async function POST(req: NextRequest) {
    try {
        const { customerId, newPin } = await req.json();

        if (!customerId || !newPin || newPin.length < 4) {
            return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
        }

        const db = getAdminFirestore();
        const customerRef = db.collection('customers').doc(customerId);
        const snap = await customerRef.get();

        if (!snap.exists) {
            return NextResponse.json({ error: 'Customer not found.' }, { status: 404 });
        }

        await customerRef.update({
            portalPin: newPin,
            portalPinHasBeenChanged: true,
        });

        return NextResponse.json({ ok: true });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[portal/update-pin]', msg);
        return NextResponse.json({ error: 'Could not update PIN. Please try again.' }, { status: 500 });
    }
}
