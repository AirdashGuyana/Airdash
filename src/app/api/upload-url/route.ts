
import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from 'uuid';

// Ensure environment variables are loaded
const B2_ENDPOINT = process.env.B2_ENDPOINT;
const B2_REGION = process.env.B2_REGION;
const B2_BUCKET_NAME = process.env.B2_BUCKET_NAME;
const B2_ACCESS_KEY_ID = process.env.B2_ACCESS_KEY_ID;
const B2_SECRET_ACCESS_KEY = process.env.B2_SECRET_ACCESS_KEY;

if (!B2_ENDPOINT || !B2_REGION || !B2_BUCKET_NAME || !B2_ACCESS_KEY_ID || !B2_SECRET_ACCESS_KEY) {
  throw new Error("Backblaze B2 environment variables are not set.");
}

const s3Client = new S3Client({
  endpoint: `https://${B2_ENDPOINT}`,
  region: B2_REGION,
  credentials: {
    accessKeyId: B2_ACCESS_KEY_ID,
    secretAccessKey: B2_SECRET_ACCESS_KEY,
  },
});

export async function POST(req: NextRequest) {
  try {
    const { contentType } = await req.json();

    if (!contentType) {
      return NextResponse.json({ error: 'Content-Type is required.' }, { status: 400 });
    }

    const fileExtension = contentType.split('/')[1] || 'bin';
    const key = `${uuidv4()}.${fileExtension}`;

    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: key,
      ContentType: contentType,
      ACL: 'public-read', // Ensure the uploaded object is publicly readable
    });
    
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });
    
    // Construct the public URL
    const publicUrl = `https://${B2_BUCKET_NAME}.${B2_ENDPOINT}/${key}`;

    return NextResponse.json({ uploadUrl, publicUrl });

  } catch (error) {
    console.error("Error generating pre-signed URL:", error);
    return NextResponse.json({ error: 'Failed to generate pre-signed URL.' }, { status: 500 });
  }
}
