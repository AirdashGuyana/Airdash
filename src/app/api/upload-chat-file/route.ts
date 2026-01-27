
import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from 'uuid';

// Environment variables for Backblaze B2
const B2_ENDPOINT = process.env.B2_ENDPOINT;
const B2_REGION = process.env.B2_REGION;
const B2_BUCKET_NAME = process.env.B2_BUCKET_NAME;
const B2_ACCESS_KEY_ID = process.env.B2_ACCESS_KEY_ID;
const B2_SECRET_ACCESS_KEY = process.env.B2_SECRET_ACCESS_KEY;

// Check for missing environment variables
if (!B2_ENDPOINT || !B2_REGION || !B2_BUCKET_NAME || !B2_ACCESS_KEY_ID || !B2_SECRET_ACCESS_KEY) {
  throw new Error("Backblaze B2 environment variables are not fully set.");
}

// Configure the S3 client for Backblaze B2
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
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
    }

    const fileBuffer = await file.arrayBuffer();
    // Keep original filename for clarity, but prefix with UUID for uniqueness in a 'chat' folder
    const key = `chat/${uuidv4()}-${file.name}`;

    // Create the command to upload the file
    const command = new PutObjectCommand({
      Bucket: B2_BUCKET_NAME,
      Key: key,
      Body: Buffer.from(fileBuffer),
      ContentType: file.type,
      ACL: 'public-read', // Make the file publicly readable
    });

    // Execute the upload command
    await s3Client.send(command);

    // Construct the public URL for the uploaded file
    const publicUrl = `https://${B2_BUCKET_NAME}.${B2_ENDPOINT}/${key}`;

    // Return the public URL and original name to the client
    return NextResponse.json({ publicUrl, originalName: file.name, fileType: file.type });

  } catch (error) {
    console.error("Error uploading chat file to Backblaze B2:", error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    return NextResponse.json({ error: 'Failed to upload file.', details: errorMessage }, { status: 500 });
  }
}
