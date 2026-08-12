import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from 'uuid';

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
    return { client: null, error: `Missing environment variables: ${missing.join(', ')}` };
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

export async function POST(req: NextRequest) {
  try {
    const { client, error: configError } = getS3Client();
    if (!client) {
      console.error('[upload-id] Storage config error:', configError);
      return NextResponse.json({ error: `Storage configuration error: ${configError}` }, { status: 500 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
    }

    const fileBuffer = await file.arrayBuffer();
    const fileExtension = file.name.split('.').pop() || 'jpg';
    const key = `${uuidv4()}.${fileExtension}`;

    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: key,
      Body: Buffer.from(fileBuffer),
      ContentType: file.type || 'image/jpeg',
      ACL: 'public-read',
    });

    await client.send(command);
    const publicUrl = `https://${B2_BUCKET_NAME}.${B2_ENDPOINT}/${key}`;
    return NextResponse.json({ publicUrl });

  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[upload-id] Upload failed:', msg);
    return NextResponse.json({ error: `Upload failed: ${msg}` }, { status: 500 });
  }
}
