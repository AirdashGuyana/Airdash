import { NextRequest, NextResponse } from 'next/server';
import {
    initializeApp as adminInitApp,
    getApps as adminGetApps,
    cert,
    applicationDefault,
} from 'firebase-admin/app';
import { getFirestore as adminGetFirestore } from 'firebase-admin/firestore';

// ─── Firebase Admin (singleton) ───────────────────────────────────────────────

function getAdminFirestore() {
    if (!adminGetApps().length) {
        const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        if (serviceAccountJson) {
            adminInitApp({ credential: cert(JSON.parse(serviceAccountJson)) });
        } else {
            adminInitApp({
                credential: applicationDefault(),
                projectId: process.env.FIREBASE_PROJECT_ID || 'studio-1834361780-ca9f5',
            });
        }
    }
    return adminGetFirestore();
}

// ─── POST /api/portal/login ───────────────────────────────────────────────────
// Body: { accountNumber: string, pin: string }
// Returns: { customer: SafeCustomer } | { error: string }

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const accountNumber: string = (body.accountNumber ?? '').trim();
        const pin: string = (body.pin ?? '').trim();

        if (!accountNumber || !pin) {
            return NextResponse.json({ error: 'Missing accountNumber or pin.' }, { status: 400 });
        }

        const db = getAdminFirestore();

        // Query by accountNumber — safe because this runs server-side (admin SDK)
        const snapshot = await db
            .collection('customers')
            .where('accountNumber', '==', accountNumber)
            .limit(1)
            .get();

        if (snapshot.empty) {
            // Generic message to prevent account enumeration
            return NextResponse.json({ error: 'Invalid account number or PIN.' }, { status: 401 });
        }

        const doc = snapshot.docs[0];
        const data = doc.data();

        if (!data.isPortalEnabled) {
            return NextResponse.json({ error: 'Portal access is not enabled for this account.' }, { status: 403 });
        }

        if (data.portalPin !== pin) {
            return NextResponse.json({ error: 'Invalid account number or PIN.' }, { status: 401 });
        }

        // Return only the fields the portal actually needs — never expose portalPin to the client
        const safeCustomer = {
            id: doc.id,
            name: data.name ?? '',
            accountNumber: data.accountNumber ?? '',
            phone: data.phone ?? '',
            address: data.address ?? '',
            idNumber: data.idNumber ?? '',
            tinNumber: data.tinNumber ?? '',
            sdNumbers: data.sdNumbers ?? '',
            isPortalEnabled: data.isPortalEnabled ?? false,
            portalPinHasBeenChanged: data.portalPinHasBeenChanged ?? false,
            idImageUrlFront: data.idImageUrlFront ?? null,
            idImageUrlBack: data.idImageUrlBack ?? null,
        };

        return NextResponse.json({ customer: safeCustomer });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[portal/login]', msg);
        return NextResponse.json({ error: 'An unexpected error occurred. Please try again.' }, { status: 500 });
    }
}
