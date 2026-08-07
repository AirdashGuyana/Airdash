import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { v4 as uuidv4 } from 'uuid';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { reportData, month } = body as { 
      reportData: any[]; 
      month: string;
    };

    if (!reportData || !Array.isArray(reportData)) {
      return NextResponse.json({ error: 'Invalid or missing report data.' }, { status: 400 });
    }

    const templatePath = path.join(process.cwd(), 'excel', 'fiu.xlsx');
    if (!fs.existsSync(templatePath)) {
      return NextResponse.json({ error: 'FIU template file not found in excel/fiu.xlsx' }, { status: 404 });
    }

    // Ensure temp directory exists
    const tempDir = path.join(process.cwd(), 'tmp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    const tempFileName = `fiu_${uuidv4()}.xlsx`;
    const tempFilePath = path.join(tempDir, tempFileName);

    // Call Python script
    const scriptPath = path.join(process.cwd(), 'scripts', 'fiu_generator.py');
    const pythonProcess = spawn('python3', [scriptPath]);
    
    const inputPayload = JSON.stringify({
      templatePath,
      outputPath: tempFilePath,
      reportData,
      month,
    });

    const pythonPromise = new Promise<void>((resolve, reject) => {
      let stderr = '';
      
      pythonProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });
      
      pythonProcess.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(stderr || `Python process exited with code ${code}`));
        }
      });
    });

    // Write input payload to stdin and close it
    pythonProcess.stdin.write(inputPayload);
    pythonProcess.stdin.end();

    await pythonPromise;

    // Read the generated output file
    if (!fs.existsSync(tempFilePath)) {
      throw new Error('Python script completed but output file was not found.');
    }

    const buffer = fs.readFileSync(tempFilePath);

    // Clean up temp file
    try {
      fs.unlinkSync(tempFilePath);
    } catch (cleanupError) {
      console.error('Failed to clean up temp file:', cleanupError);
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="FIU_Report_${month.replace(/\s+/g, '_')}.xlsx"`,
      },
    });
  } catch (error) {
    console.error('Error generating FIU report:', error);
    return NextResponse.json({ error: 'Failed to generate Excel file: ' + (error as Error).message }, { status: 500 });
  }
}
