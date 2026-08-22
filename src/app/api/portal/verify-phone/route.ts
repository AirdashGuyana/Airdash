import { NextRequest, NextResponse } from 'next/server';
import {
    initializeApp as adminInitApp,
    getApps as adminGetApps,
    cert,
    applicationDefault,
} from 'firebase-admin/app';
import { getFirestore as adminGetFirestore } from 'firebase-admin/firestore';
import { getAuth as adminGetAuth } from 'firebase-admin/auth';

function initAdmin() {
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
    return {
        db: adminGetFirestore(),
        auth: adminGetAuth(),
    };
}

// POST /api/portal/verify-phone
// Body: { idToken: string }
// Called after Firebase Phone Auth succeeds on the client.
// Verifies the Firebase ID token, extracts the phone number,
// looks up the matching customer, returns safe customer fields.
export async function POST(req: NextRequest) {
    try {
        const { idToken } = await req.json();
        if (!idToken) {
            return NextResponse.json({ error: 'Missing ID token.' }, { status: 400 });
        }

        const { db, auth } = initAdmin();

        // Verify the Firebase token — this proves the phone number was genuinely verified by Firebase
        const decoded = await auth.verifyIdToken(idToken);
        const firebasePhone = decoded.phone_number;

        if (!firebasePhone) {
            return NextResponse.json({ error: 'Token does not contain a verified phone number.' }, { status: 400 });
        }

        // Normalise the Firebase E.164 phone for matching against stored numbers.
        // We try both the raw E.164 and a localised version to be flexible.
        const rawDigits = firebasePhone.replace(/\D/g, '');

        // Build candidate phone strings to match against Firestore
        const candidates = new Set<string>([
            firebasePhone,               // +15921234567
            rawDigits,                   // 15921234567
            rawDigits.replace(/^1/, ''), // 5921234567 (strip leading 1 for North America)
        ]);

        // Query customers — try each candidate until we find a match
        let customerSnap: FirebaseFirestore.QueryDocumentSnapshot | null = null;

        for (const candidate of candidates) {
            const snap = await db
                .collection('customers')
                .where('phone', '==', candidate)
                .limit(1)
                .get();

            if (!snap.empty) {
                customerSnap = snap.docs[0];
                break;
            }
        }

        // Also try matching the last 7 digits as a fallback for loosely formatted numbers
        if (!customerSnap) {
            const last7 = rawDigits.slice(-7);
            const allCustomers = await db.collection('customers').get();
            for (const doc of allCustomers.docs) {
                const storedPhone = (doc.data().phone ?? '').replace(/\D/g, '');
                if (storedPhone.endsWith(last7) && storedPhone.length >= 7) {
                    customerSnap = doc;
                    break;
                }
            }
        }

        if (!customerSnap) {
            return NextResponse.json({
                error: 'No portal account found for this phone number. Please contact the office.',
            }, { status: 404 });
        }

        const data = customerSnap.data();

        if (!data.isPortalEnabled) {
            return NextResponse.json({ error: 'Portal access is not enabled for this account.' }, { status: 403 });
        }

        // Return safe customer fields — same shape as /api/portal/login
        const safeCustomer = {
            id: customerSnap.id,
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
        console.error('[portal/verify-phone]', msg);
        return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 500 });
    }
}
