import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import * as fflate from 'fflate';

// Case-insensitive map to match exact case-sensitive Town dropdown list in TABLES_ sheet
const VAL_TOWNS: Record<string, string> = {
  'georgetown': 'Georgetown',
  'anna regina': 'Anna Regina',
  'corriverton': 'Corriverton',
  'rose hall': 'Rose Hall',
  'new amsterdam': 'New Amsterdam',
  'linden': 'Linden',
  'mahdia': 'Mahdia',
  'lethem': 'Lethem',
  'mabaruma': 'Mabaruma',
  'bartica': 'Bartica',
  'not applicable': 'Not Applicable'
};

// Map to match exact case-sensitive ID Type dropdown list in TABLES_ sheet
const VAL_ID_TYPES: Record<string, string> = {
  'PASSPORT': 'Passport',
  'ID': 'National ID',
  'DRIVERS': "Driver's Licence"
};

function escapeXml(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function parseCustomerName(fullName: string) {
  const clean = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { firstName: '', otherName: '', surname: '' };
  const parts = clean.split(' ');
  if (parts.length === 1) return { firstName: parts[0], otherName: '', surname: '' };
  if (parts.length === 2) return { firstName: parts[0], otherName: '', surname: parts[1] };
  const firstName = parts[0];
  const surname = parts[parts.length - 1];
  const otherName = parts.slice(1, -1).join(' ');
  return { firstName, otherName, surname };
}

function parseAddressString(addressStr: string) {
  if (!addressStr) return { lot: '', street: '', town: '', region: '' };
  const lower = addressStr.toLowerCase();

  // 1. Parse Region
  let region = '';
  const regMatch = lower.match(/\b(?:region|reg\.?|r|rg)\s*(\d+)\b/i);
  if (regMatch) {
    region = regMatch[1];
  }

  // 2. Parse Lot
  let lot = '';
  const lotMatch = lower.match(/\b(?:lot|l\.?|l#)\s*([a-zA-Z0-9\-/]+)/i);
  if (lotMatch) {
    lot = lotMatch[1];
  }

  // 3. Parse Town
  let town = '';
  for (const t of Object.keys(VAL_TOWNS)) {
    if (lower.includes(t)) {
      town = VAL_TOWNS[t];
      break;
    }
  }

  // 4. Parse Street
  const parts = addressStr.split(',').map(p => p.trim()).filter(Boolean);
  const streetParts: string[] = [];
  for (const part of parts) {
    const partLower = part.toLowerCase();
    if (/\b(?:lot|l#)\b/i.test(part) || (lot && partLower.includes(lot.toLowerCase()))) {
      const cleaned = part.replace(/\b(?:lot|l\.?|l#)\s*[a-zA-Z0-9\-/]+/gi, '').trim();
      if (cleaned) streetParts.push(cleaned);
      continue;
    }
    if (/\b(?:region|reg\.?)\b/i.test(part) || (region && new RegExp('\\b(?:region|reg\\.?)\\s*' + region + '\\b', 'i').test(part))) {
      continue;
    }
    if (town && partLower.includes(town.toLowerCase())) {
      continue;
    }
    streetParts.push(part);
  }

  const street = streetParts.join(', ');
  if (!town && parts.length >= 2) {
    const fallbackTown = parts[parts.length - 1].toLowerCase().includes('region')
      ? parts[parts.length - 2].toLowerCase()
      : parts[parts.length - 1].toLowerCase();
    if (VAL_TOWNS[fallbackTown]) {
      town = VAL_TOWNS[fallbackTown];
    } else {
      town = fallbackTown.charAt(0).toUpperCase() + fallbackTown.slice(1);
    }
  }

  return { lot, street, town, region };
}

function cleanTown(parsedTown: string) {
  if (!parsedTown) return 'Not Applicable';
  const clean = parsedTown.trim().toLowerCase();
  if (VAL_TOWNS[clean]) return VAL_TOWNS[clean];
  return parsedTown.charAt(0).toUpperCase() + parsedTown.slice(1);
}

function cleanIdType(idType: string) {
  if (!idType) return 'National ID';
  const clean = idType.trim().toUpperCase();
  if (VAL_ID_TYPES[clean]) return VAL_ID_TYPES[clean];
  return 'National ID';
}

function parseToDate(dateStr: any): Date | null {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
  const str = String(dateStr).trim();
  if (str.includes('.')) {
    const parts = str.split('.').map(Number);
    if (parts.length === 3) {
      const d = new Date(Date.UTC(parts[2], parts[1] - 1, parts[0]));
      return isNaN(d.getTime()) ? null : d;
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function toExcelSerialDate(date: Date): number {
  // Excel epoch is 1899-12-30 (accounts for Excel 1900 leap year compatibility)
  const epoch = Date.UTC(1899, 11, 30);
  const msPerDay = 24 * 60 * 60 * 1000;
  const utcDate = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.round((utcDate - epoch) / msPerDay);
}

function findTemplatePath(filename: string): string | null {
  const candidates = [
    path.join(process.cwd(), 'excel', filename),
    path.join(process.cwd(), 'public', 'excel', filename),
    path.join(__dirname, '..', '..', '..', '..', 'excel', filename),
    path.join(__dirname, '..', '..', '..', '..', 'public', 'excel', filename),
    path.join(__dirname, '..', '..', '..', 'excel', filename),
    path.join(__dirname, '..', '..', '..', 'public', 'excel', filename),
    path.join(__dirname, '..', '..', 'excel', filename),
    `/Users/bissonsingh/Desktop/venitagoldtrading/excel/${filename}`,
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

let cachedTemplateBuffer: Buffer | null = null;
function getTemplateBuffer(): Buffer {
  if (cachedTemplateBuffer) {
    return cachedTemplateBuffer;
  }
  const templatePath = findTemplatePath('fiu.xlsx');
  if (!templatePath) {
    throw new Error('FIU template file not found in excel/fiu.xlsx');
  }
  cachedTemplateBuffer = fs.readFileSync(templatePath);
  return cachedTemplateBuffer;
}

interface RowData {
  id?: string;
  period?: string;
  surname?: string;
  firstName?: string;
  otherName?: string;
  addr1?: string;
  addr2?: string;
  town?: string;
  country?: string;
  idType?: string;
  idCountry?: string;
  idNumber?: string;
  excelDate?: number | null;
  sdNumber?: string;
  txType?: string;
  currency?: string;
  amount?: number | null;
  paymentMode?: string;
  entity?: string;
  reportType?: string;
}

function buildRowXml(rowNum: number, data: RowData): string {
  const ht = rowNum === 2 ? ' ht="21.2" customHeight="1"' : ' ht="16.35" customHeight="1"';
  let xml = `<row r="${rowNum}" spans="1:24"${ht}>`;

  // Col 1 (A): tx.id
  if (data.id) xml += `<c r="A${rowNum}" s="34" t="inlineStr"><is><t>${escapeXml(data.id)}</t></is></c>`;
  else xml += `<c r="A${rowNum}" s="34"/>`;

  // Col 2 (B): reportingPeriod
  if (data.period) xml += `<c r="B${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.period)}</t></is></c>`;
  else xml += `<c r="B${rowNum}" s="35"/>`;

  // Col 3 (C): surname
  if (data.surname) xml += `<c r="C${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.surname)}</t></is></c>`;
  else xml += `<c r="C${rowNum}" s="35"/>`;

  // Col 4 (D): firstName
  if (data.firstName) xml += `<c r="D${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.firstName)}</t></is></c>`;
  else xml += `<c r="D${rowNum}" s="35"/>`;

  // Col 5 (E): otherName
  if (data.otherName) xml += `<c r="E${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.otherName)}</t></is></c>`;
  else xml += `<c r="E${rowNum}" s="35"/>`;

  // Col 6 (F): company name
  xml += `<c r="F${rowNum}" s="35"/>`;

  // Col 7 (G): address line 1
  if (data.addr1) xml += `<c r="G${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.addr1)}</t></is></c>`;
  else xml += `<c r="G${rowNum}" s="35"/>`;

  // Col 8 (H): address line 2 (region)
  if (data.addr2) xml += `<c r="H${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.addr2)}</t></is></c>`;
  else xml += `<c r="H${rowNum}" s="35"/>`;

  // Col 9 (I): town
  if (data.town) xml += `<c r="I${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.town)}</t></is></c>`;
  else xml += `<c r="I${rowNum}" s="35"/>`;

  // Col 10 (J): country
  if (data.country) xml += `<c r="J${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.country)}</t></is></c>`;
  else xml += `<c r="J${rowNum}" s="35"/>`;

  // Col 11 (K): id type
  if (data.idType) xml += `<c r="K${rowNum}" t="inlineStr"><is><t>${escapeXml(data.idType)}</t></is></c>`;
  else xml += `<c r="K${rowNum}"/>`;

  // Col 12 (L): id country
  if (data.idCountry) xml += `<c r="L${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.idCountry)}</t></is></c>`;
  else xml += `<c r="L${rowNum}" s="35"/>`;

  // Col 13 (M): id number
  if (data.idNumber) xml += `<c r="M${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.idNumber)}</t></is></c>`;
  else xml += `<c r="M${rowNum}" s="35"/>`;

  // Col 14 (N): DOB
  xml += `<c r="N${rowNum}" s="36"/>`;

  // Col 15 (O): transaction date (native Excel serial date number with style 36)
  if (data.excelDate !== undefined && data.excelDate !== null) {
    xml += `<c r="O${rowNum}" s="36"><v>${data.excelDate}</v></c>`;
  } else {
    xml += `<c r="O${rowNum}" s="36"/>`;
  }

  // Col 16 (P): vehicle reg
  xml += `<c r="P${rowNum}" s="35"/>`;

  // Col 17 (Q): production sheet / SD number
  if (data.sdNumber) xml += `<c r="Q${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.sdNumber)}</t></is></c>`;
  else xml += `<c r="Q${rowNum}" s="35"/>`;

  // Col 18 (R): transaction type
  if (data.txType) xml += `<c r="R${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.txType)}</t></is></c>`;
  else xml += `<c r="R${rowNum}" s="35"/>`;

  // Col 19 (S): currency
  if (data.currency) xml += `<c r="S${rowNum}" s="37" t="inlineStr"><is><t>${escapeXml(data.currency)}</t></is></c>`;
  else xml += `<c r="S${rowNum}" s="37"/>`;

  // Col 20 (T): transaction amount
  if (data.amount !== undefined && data.amount !== null) {
    xml += `<c r="T${rowNum}" s="38"><v>${data.amount}</v></c>`;
  } else {
    xml += `<c r="T${rowNum}" s="38"/>`;
  }

  // Col 21 (U): mode of payment
  if (data.paymentMode) xml += `<c r="U${rowNum}" s="38" t="inlineStr"><is><t>${escapeXml(data.paymentMode)}</t></is></c>`;
  else xml += `<c r="U${rowNum}" s="38"/>`;

  // Col 22 (V): carats
  xml += `<c r="V${rowNum}" s="39"/>`;

  // Col 23 (W): reporting entity
  if (data.entity) xml += `<c r="W${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.entity)}</t></is></c>`;
  else xml += `<c r="W${rowNum}" s="35"/>`;

  // Col 24 (X): report type
  if (data.reportType) xml += `<c r="X${rowNum}" s="35" t="inlineStr"><is><t>${escapeXml(data.reportType)}</t></is></c>`;
  else xml += `<c r="X${rowNum}" s="35"/>`;

  xml += '</row>';
  return xml;
}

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

    const templateBuffer = getTemplateBuffer();

    // 100% faithful OpenXML template preservation:
    // By preserving the template archive with fflate, all original tables (table1..9),
    // drawings, themes, relationships, and data validations remain 100% intact.
    // This completely prevents the corruption & recovery errors caused by full ExcelJS serialization.
    const unzipped = fflate.unzipSync(templateBuffer);
    const sheet1Entry = unzipped['xl/worksheets/sheet1.xml'];

    if (!sheet1Entry) {
      return NextResponse.json({ error: 'sheet1.xml not found in FIU template.' }, { status: 404 });
    }

    const sheet1Xml = fflate.strFromU8(sheet1Entry);

    // Find row 2 start and row 5001 end
    const r2Start = sheet1Xml.indexOf('<row r="2"');
    const lastRowTag = sheet1Xml.lastIndexOf('<row r="5001"');
    const r5001End = sheet1Xml.indexOf('</row>', lastRowTag) + 6;

    if (r2Start === -1 || lastRowTag === -1) {
      throw new Error('Template row bounds not found in sheet1.xml');
    }

    // Unpack all transaction items
    const allTxs: { tx: any; customer: any }[] = [];
    for (const item of reportData) {
      const customer = item.customer || {};
      for (const tx of (item.transactions || [])) {
        allTxs.push({ tx, customer });
      }
    }

    // Reporting period formatting (e.g., "August 2026" -> "08/2026")
    let reportingPeriod = month || '';
    try {
      const dateObj = new Date(month);
      if (!isNaN(dateObj.getTime())) {
        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
        const yyyy = dateObj.getFullYear();
        reportingPeriod = `${mm}/${yyyy}`;
      }
    } catch {
      // Keep month as-is
    }

    const N = allTxs.length;
    let rowsXml = '';

    // Write populated transaction rows
    for (let i = 0; i < N; i++) {
      const rowIdx = 2 + i;
      const { tx, customer } = allTxs[i];

      const { firstName, otherName, surname } = parseCustomerName(customer.name || tx.customerName || '');

      let lot = '';
      let street = '';
      let town = '';
      let region = '';

      const addrStruct = tx.addressStructured || customer.addressStructured;
      if (addrStruct && addrStruct.street && addrStruct.town) {
        lot = addrStruct.lot || '';
        street = addrStruct.street || '';
        town = addrStruct.town || '';
        region = addrStruct.region || '';
      } else {
        const rawAddress = tx.address || customer.address || '';
        const parsed = parseAddressString(rawAddress);
        lot = parsed.lot;
        street = parsed.street;
        town = parsed.town;
        region = parsed.region;
      }

      let addrLine1 = '';
      if (lot && street) {
        addrLine1 = `Lot ${lot}, ${street}`;
      } else if (lot) {
        addrLine1 = `Lot ${lot}`;
      } else {
        addrLine1 = street;
      }

      const d = parseToDate(tx.date);
      const excelDate = d ? toExcelSerialDate(d) : null;
      const rawIdType = customer.idType || tx.idType || '';

      const rowData: RowData = {
        id: String(tx.id || ''),
        period: reportingPeriod,
        surname,
        firstName,
        otherName,
        addr1: addrLine1,
        addr2: region ? `Region ${region}` : '',
        town: cleanTown(town),
        country: 'Guyana',
        idType: cleanIdType(rawIdType),
        idCountry: 'Guyana',
        idNumber: String(customer.idNumber || tx.idNumber || ''),
        excelDate,
        sdNumber: String(tx.sdNumber || ''),
        txType: 'Purchase',
        currency: 'GYD',
        amount: Number(tx.total || 0),
        paymentMode: 'Cash',
        entity: 'Venita Gold Trading',
        reportType: 'DEALERS IN PRECIOUS STONES & MINERALS - TR',
      };

      rowsXml += buildRowXml(rowIdx, rowData);
    }

    // Clean remaining template rows up to 5001 (removes default placeholders)
    const maxRow = Math.max(5001, 1 + N);
    for (let rowIdx = 2 + N; rowIdx <= maxRow; rowIdx++) {
      rowsXml += buildRowXml(rowIdx, {});
    }

    // Splice new rows into sheet1.xml
    const newSheet1Xml = sheet1Xml.slice(0, r2Start) + rowsXml + sheet1Xml.slice(r5001End);
    unzipped['xl/worksheets/sheet1.xml'] = fflate.strToU8(newSheet1Xml);

    // If transactions exceed 5,000, expand table1.xml definition
    if (N > 5000 && unzipped['xl/tables/table1.xml']) {
      const table1Xml = fflate.strFromU8(unzipped['xl/tables/table1.xml']);
      const updatedTable1 = table1Xml
        .replace(/ref="A1:X\d+"/g, `ref="A1:X${1 + N}"`)
        .replace(/autoFilter ref="A1:X\d+"/g, `autoFilter ref="A1:X${1 + N}"`);
      unzipped['xl/tables/table1.xml'] = fflate.strToU8(updatedTable1);
    }

    // Compress back into complete OpenXML XLSX workbook
    const zipBytes = fflate.zipSync(unzipped);
    const buffer = Buffer.from(zipBytes);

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
