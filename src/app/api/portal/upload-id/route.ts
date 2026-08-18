import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import {
    initializeApp as adminInitApp,
    getApps as adminGetApps,
    cert,
    applicationDefault,
} from 'firebase-admin/app';
import { getFirestore as adminGetFirestore } from 'firebase-admin/firestore';

// ─── B2 Storage client ────────────────────────────────────────────────────────

const B2_ENDPOINT = process.env.B2_ENDPOINT;
const B2_REGION = process.env.B2_REGION;
const B2_BUCKET_NAME = process.env.B2_BUCKET_NAME;
const B2_ACCESS_KEY_ID = process.env.B2_ACCESS_KEY_ID;
const B2_SECRET_ACCESS_KEY = process.env.B2_SECRET_ACCESS_KEY;

let s3Client: S3Client | null = null;

function getS3Client() {
    if (s3Client) return { client: s3Client, error: null };
    const missing: string[] = [];
    if (!B2_ENDPOINT) missing.push('B2_ENDPOINT');
    if (!B2_REGION) missing.push('B2_REGION');
    if (!B2_BUCKET_NAME) missing.push('B2_BUCKET_NAME');
    if (!B2_ACCESS_KEY_ID) missing.push('B2_ACCESS_KEY_ID');
    if (!B2_SECRET_ACCESS_KEY) missing.push('B2_SECRET_ACCESS_KEY');
    if (missing.length > 0) {
        return { client: null, error: `Missing env vars: ${missing.join(', ')}` };
    }
    s3Client = new S3Client({
        endpoint: `https://${B2_ENDPOINT}`,
        region: B2_REGION!,
        credentials: {
            accessKeyId: B2_ACCESS_KEY_ID!,
            secretAccessKey: B2_SECRET_ACCESS_KEY!,
        },
    });
    return { client: s3Client, error: null };
}

// ─── Firebase Admin (singleton) ───────────────────────────────────────────────

function getAdminFirestore() {
    if (!adminGetApps().length) {
        // Use Application Default Credentials when a service account JSON is available,
        // OR initialise with just the projectId for environments that have ADC set up
        // (e.g., Firebase App Hosting / Cloud Run).
        const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        if (serviceAccountJson) {
            const serviceAccount = JSON.parse(serviceAccountJson);
            adminInitApp({
                credential: cert(serviceAccount),
            });
        } else {
            // Fallback: use Application Default Credentials
            adminInitApp({
                credential: applicationDefault(),
                projectId: process.env.FIREBASE_PROJECT_ID || 'studio-1834361780-ca9f5',
            });
        }
    }
    return adminGetFirestore();
}

// ─── Route Handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
    try {
        const { client, error: configError } = getS3Client();
        if (!client) {
            return NextResponse.json({ error: `Storage config error: ${configError}` }, { status: 500 });
        }

        const formData = await req.formData();
        const file = formData.get('file') as File | null;
        const customerId = formData.get('customerId') as string | null;
        const side = formData.get('side') as 'front' | 'back' | null;

        if (!file || !customerId || !side) {
            return NextResponse.json({ error: 'Missing required fields: file, customerId, side.' }, { status: 400 });
        }
        if (side !== 'front' && side !== 'back') {
            return NextResponse.json({ error: 'side must be "front" or "back".' }, { status: 400 });
        }

        // ── Upload to B2 ──────────────────────────────────────────────────────
        const fileBuffer = await file.arrayBuffer();
        const fileExtension = file.name.split('.').pop() || 'jpg';
        const key = `customer-ids/${customerId}/${side}-${uuidv4()}.${fileExtension}`;

        const command = new PutObjectCommand({
            Bucket: B2_BUCKET_NAME,
            Key: key,
            Body: Buffer.from(fileBuffer),
            ContentType: file.type || 'image/jpeg',
            ACL: 'public-read',
        });

        await client.send(command);
        const publicUrl = `https://${B2_BUCKET_NAME}.${B2_ENDPOINT}/${key}`;

        // ── Update Firestore via Admin SDK (bypasses security rules) ──────────
        const db = getAdminFirestore();
        const fieldKey = side === 'front' ? 'idImageUrlFront' : 'idImageUrlBack';
        await db.collection('customers').doc(customerId).update({ [fieldKey]: publicUrl });

        return NextResponse.json({ publicUrl });
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('[portal/upload-id]', msg);
        return NextResponse.json({ error: `Upload failed: ${msg}` }, { status: 500 });
    }
}
