import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const docFormat = payload.format === 'docx' ? 'docx' : 'xlsx';

    const scriptPath = path.join(process.cwd(), 'scripts', 'declaration_generator.py');

    // Spawn child Python process
    const pythonProcess = spawn('python3', [scriptPath]);

    // Pipe stdin parameters
    pythonProcess.stdin.write(JSON.stringify(payload));
    pythonProcess.stdin.end();

    const chunks: Buffer[] = [];
    const errorChunks: Buffer[] = [];

    // Read binary output
    await new Promise<void>((resolve, reject) => {
      pythonProcess.stdout.on('data', (data) => {
        chunks.push(data);
      });

      pythonProcess.stderr.on('data', (data) => {
        errorChunks.push(data);
      });

      pythonProcess.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          const errText = Buffer.concat(errorChunks).toString();
          reject(new Error(`Python process exited with code ${code}. Error: ${errText}`));
        }
      });

      pythonProcess.on('error', (err) => {
        reject(err);
      });
    });

    const fileBuffer = Buffer.concat(chunks);
    const customerName = payload.customer?.name?.replace(/[^a-zA-Z0-9]/g, '_') || 'Customer';
    const year = payload.year || 'Statement';

    const headers = new Headers();
    if (docFormat === 'docx') {
      headers.set('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      headers.set('Content-Disposition', `attachment; filename="Declaration_${customerName}_${year}.docx"`);
    } else {
      headers.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      headers.set('Content-Disposition', `attachment; filename="Statement_${customerName}_${year}.xlsx"`);
    }

    return new NextResponse(fileBuffer, {
      status: 200,
      headers,
    });

  } catch (err: any) {
    console.error('Error generating yearly declaration:', err);
    return NextResponse.json(
      { error: 'Failed to compile document', details: err.message },
      { status: 500 }
    );
  }
}
