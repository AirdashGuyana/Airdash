import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import * as fflate from 'fflate';
import ExcelJS from 'exceljs';
import { YEARLY_DOCX_BASE64 } from '@/lib/yearly-docx-template';

function escapeXml(str: string | number | undefined | null): string {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function findTemplatePath(filename: string): string | null {
  const candidates = [
    path.join(process.cwd(), 'yearly', filename),
    path.join(process.cwd(), 'public', 'yearly', filename),
    path.join(process.cwd(), filename),
    path.join(__dirname, '..', '..', '..', '..', 'yearly', filename),
    path.join(__dirname, '..', '..', '..', '..', 'public', 'yearly', filename),
    path.join(__dirname, '..', '..', '..', 'yearly', filename),
    `/Users/bissonsingh/Desktop/venitagoldtrading/yearly/${filename}`,
    `/Users/bissonsingh/Desktop/PrimeOS/Yearly/${filename}`,
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore filesystem access errors
    }
  }
  return null;
}

function replaceParagraphTextSafely(pXml: string, newText: string): string {
  let isFirst = true;
  return pXml.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, () => {
    if (isFirst) {
      isFirst = false;
      return `<w:t xml:space="preserve">${escapeXml(newText)}</w:t>`;
    } else {
      return '<w:t></w:t>';
    }
  });
}

function generateDocxBuffer(templateBuf: Buffer, payload: any): Buffer {
  const unzipped = fflate.unzipSync(new Uint8Array(templateBuf));
  let xmlStr = fflate.strFromU8(unzipped['word/document.xml']);

  const customer = payload.customer || {};
  const company = payload.company || {};
  const year = payload.year || new Date().getFullYear();
  const transactions = payload.transactions || [];

  let totalDwt = 0;
  let totalGross = 0;
  let totalRoyalty = 0;
  let totalTax = 0;

  for (const tx of transactions) {
    const amountDwt = Number(tx.amountDwt || 0);

    let grossVal = 0;
    if (tx.g !== undefined && tx.g !== null && Number(tx.g) > 0) {
      grossVal = Number(tx.g);
    } else if (amountDwt > 0 && tx.grossDwt && Number(tx.grossDwt) > 0) {
      const gDwt = Number(tx.grossDwt);
      grossVal = gDwt > 100000 && amountDwt < 5 ? gDwt : (amountDwt * gDwt);
    } else if (tx.grossDwt && Number(tx.grossDwt) > 0) {
      grossVal = Number(tx.grossDwt);
    } else if (tx.total && Number(tx.total) > 0) {
      grossVal = Math.round((Number(tx.total) / 0.925) * 100) / 100;
    }

    let royaltyVal = Number(tx.r || 0);
    if (!royaltyVal && grossVal > 0) {
      royaltyVal = Math.round(grossVal * 0.05 * 100) / 100;
    }

    let taxVal = Number(tx.t || 0);
    if (!taxVal && grossVal > 0) {
      taxVal = Math.round(grossVal * 0.025 * 100) / 100;
    }

    totalDwt += amountDwt;
    totalGross += grossVal;
    totalRoyalty += royaltyVal;
    totalTax += taxVal;
  }

  const customerName = (customer.name || 'Customer').trim();
  const customerAddress = (customer.address || 'Campbelltown Village').trim();
  const companyName = company.name || 'Venita Gold Trading';
  const companyAddress = company.address || '111 Miles Mahdia, Potaro-Siparuni, Guyana';
  const companyTin = company.tin || '1155846921';
  const companyEmail = company.email || 'Office@venitagoldtrading.com';
  const companyPhone = company.phone || '592-601-5609';
  const signatoryName = company.signatory || 'Venita Singh';

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const now = new Date();
  const todayFormatted = `${now.getDate()}/${months[now.getMonth()]}/${now.getFullYear()}`;

  const pChunks = xmlStr.split('</w:p>');

  if (pChunks.length >= 50) {
    pChunks[2] = replaceParagraphTextSafely(pChunks[2], companyName.toUpperCase());
    pChunks[3] = replaceParagraphTextSafely(pChunks[3], companyAddress);
    pChunks[4] = replaceParagraphTextSafely(pChunks[4], 'TIN:' + companyTin);
    pChunks[5] = replaceParagraphTextSafely(pChunks[5], companyEmail);
    pChunks[6] = replaceParagraphTextSafely(pChunks[6], companyPhone);

    pChunks[12] = replaceParagraphTextSafely(pChunks[12], todayFormatted);
    pChunks[13] = replaceParagraphTextSafely(pChunks[13], customerName);
    pChunks[14] = replaceParagraphTextSafely(pChunks[14], customerAddress);

    const recitalText = `To whom this may concern, this is to certify that for the year ${year}, ${customerName} have sold the below stated quantity of burnt raw gold to ${companyName}, a licenced gold trader of the Guyana Geology & Mines Commission.  `;
    pChunks[16] = replaceParagraphTextSafely(pChunks[16], recitalText);

    // Table Row 2 metrics
    const dwtFormatted = Number(totalDwt.toFixed(2)).toString();
    const grossFormatted = Math.round(totalGross) === totalGross ? totalGross.toString() : totalGross.toFixed(2);
    const royaltyFormatted = Math.round(totalRoyalty) === totalRoyalty ? totalRoyalty.toString() : totalRoyalty.toFixed(2);
    const taxFormatted = Math.round(totalTax) === totalTax ? totalTax.toString() : totalTax.toFixed(2);

    pChunks[37] = replaceParagraphTextSafely(pChunks[37], String(year));
    pChunks[39] = replaceParagraphTextSafely(pChunks[39], dwtFormatted);
    pChunks[41] = replaceParagraphTextSafely(pChunks[41], grossFormatted);
    pChunks[42] = replaceParagraphTextSafely(pChunks[42], royaltyFormatted);
    pChunks[43] = replaceParagraphTextSafely(pChunks[43], taxFormatted);

    pChunks[48] = replaceParagraphTextSafely(pChunks[48], signatoryName);

    xmlStr = pChunks.join('</w:p>');
  }

  unzipped['word/document.xml'] = fflate.strToU8(xmlStr);
  const zipped = fflate.zipSync(unzipped);
  return Buffer.from(zipped);
}

function parseTransactionDateMs(dateStr: unknown): number {
  if (!dateStr || typeof dateStr !== 'string') return 0;
  const trimmed = dateStr.trim();
  if (!trimmed) return 0;
  if (trimmed.includes('.')) {
    const parts = trimmed.split('.');
    if (parts.length === 3) {
      const day = Number(parts[0]);
      const month = Number(parts[1]) - 1;
      const rawYear = Number(parts[2]);
      const year = rawYear < 100 ? 2000 + rawYear : rawYear;
      const d = new Date(year, month, day);
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

function makeSafeSheetName(sdKey: string, usedNames: Set<string>): string {
  const isUnspecified = sdKey === 'Unspecified';
  const cleaned = sdKey.replace(/[\\/?*[\]:]/g, '-').replace(/\s+/g, ' ').trim();
  const baseRaw = isUnspecified
    ? 'No SD'
    : /^sd[\s_-]/i.test(cleaned)
      ? cleaned
      : `SD ${cleaned}`;

  const maxLen = 31;
  let candidate = baseRaw.slice(0, maxLen).trim() || 'No SD';
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffixStr = ` (${suffix})`;
    candidate = `${baseRaw.slice(0, maxLen - suffixStr.length).trim()}${suffixStr}`;
    suffix++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function populateSdWorksheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  sdLabel: string,
  customer: any,
  company: any,
  year: number | string,
  transactions: any[]
) {
  const ws = workbook.addWorksheet(sheetName);

  // Title
  ws.mergeCells('B1:M1');
  const b1 = ws.getCell('B1');
  b1.value = 'GUYANA GOLD BOARD';
  b1.font = { name: 'Arial', size: 12, bold: true };
  b1.alignment = { horizontal: 'center' };

  // Customer metadata
  ws.getCell('B2').value = 'Name of Customer: ….....................................................';
  ws.getCell('B2').font = { name: 'Arial', size: 10 };
  ws.getCell('D2').value = customer.name || 'N/A';
  ws.getCell('D2').font = { name: 'Arial', size: 10, bold: true };

  ws.getCell('B3').value = 'Reporting Period: …........................................................';
  ws.getCell('B3').font = { name: 'Arial', size: 10 };
  ws.getCell('D3').value = year;
  ws.getCell('D3').font = { name: 'Arial', size: 10, bold: true };

  ws.getCell('I3').value = 'S.D NO: …........................................';
  ws.getCell('I3').font = { name: 'Arial', size: 10 };
  ws.getCell('K3').value = sdLabel;
  ws.getCell('K3').font = { name: 'Arial', size: 10, bold: true };

  ws.getCell('B4').value = 'Entity sold at: …..............................................................';
  ws.getCell('B4').font = { name: 'Arial', size: 10 };
  ws.getCell('D4').value = company.name || 'Venita Gold Trading';
  ws.getCell('D4').font = { name: 'Arial', size: 10, bold: true };

  ws.getCell('I4').value = 'T.I.N NO: …......................................';
  ws.getCell('I4').font = { name: 'Arial', size: 10 };
  ws.getCell('K4').value = customer.tin || 'N/A';
  ws.getCell('K4').font = { name: 'Arial', size: 10, bold: true };

  // Headers (Rows 5 and 6)
  ws.getCell('B5').value = 'Date';
  ws.getCell('C5').value = 'Receipt No.';
  ws.getCell('D5').value = 'Quantity';
  ws.getCell('G5').value = 'Purity (%)';
  ws.getCell('H5').value = 'Exchange Rate';
  ws.getCell('I5').value = 'Price per Oz (USD)';
  ws.getCell('J5').value = 'Gross Value';
  ws.getCell('K5').value = 'Royalty';
  ws.getCell('L5').value = 'Tax';
  ws.getCell('M5').value = 'Net Value';

  ws.getCell('D6').value = 'Grams';
  ws.getCell('E6').value = 'Oz';
  ws.getCell('F6').value = 'Dwt';

  ws.mergeCells('B5:B6');
  ws.mergeCells('C5:C6');
  ws.mergeCells('D5:F5');
  ws.mergeCells('G5:G6');
  ws.mergeCells('H5:H6');
  ws.mergeCells('I5:I6');
  ws.mergeCells('J5:J6');
  ws.mergeCells('K5:K6');
  ws.mergeCells('L5:L6');
  ws.mergeCells('M5:M6');

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FFA0A0A0' } },
    left: { style: 'thin' as const, color: { argb: 'FFA0A0A0' } },
    bottom: { style: 'thin' as const, color: { argb: 'FFA0A0A0' } },
    right: { style: 'thin' as const, color: { argb: 'FFA0A0A0' } }
  };

  for (let r = 5; r <= 6; r++) {
    for (let c = 2; c <= 13; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    }
  }

  const startRow = 7;
  let currRow = startRow;

  for (const tx of transactions) {
    const r = ws.getRow(currRow);
    const amountDwt = Number(tx.amountDwt || 0);
    const exchangeRate = Number(tx.er || tx.exchangeRate || 210.0);
    const usRate = Number(tx.usRate || tx.usdRate || tx.pricePerOzUsd || 0);

    // Robust Gross Value determination:
    // 1. tx.g (direct gross in GYD)
    // 2. tx.amountDwt * tx.grossDwt (if tx.grossDwt is unit price per dwt)
    // 3. tx.grossDwt (if already total gross GYD)
    // 4. tx.total / 0.925 (derived from net payout)
    let grossVal = 0;
    if (tx.g !== undefined && tx.g !== null && Number(tx.g) > 0) {
      grossVal = Number(tx.g);
    } else if (amountDwt > 0 && tx.grossDwt && Number(tx.grossDwt) > 0) {
      const gDwt = Number(tx.grossDwt);
      grossVal = gDwt > 100000 && amountDwt < 5 ? gDwt : (amountDwt * gDwt);
    } else if (tx.grossDwt && Number(tx.grossDwt) > 0) {
      grossVal = Number(tx.grossDwt);
    } else if (tx.total && Number(tx.total) > 0) {
      grossVal = Math.round((Number(tx.total) / 0.925) * 100) / 100;
    }

    let royaltyVal = Number(tx.r || 0);
    if (!royaltyVal && grossVal > 0) {
      royaltyVal = Math.round(grossVal * 0.05 * 100) / 100;
    }

    let taxVal = Number(tx.t || 0);
    if (!taxVal && grossVal > 0) {
      taxVal = Math.round(grossVal * 0.025 * 100) / 100;
    }

    let netVal = Number(tx.total || 0);
    if (!netVal && grossVal > 0) {
      netVal = Math.round((grossVal - royaltyVal - taxVal) * 100) / 100;
    }

    // Col B (2): Date
    r.getCell(2).value = tx.date || '';
    r.getCell(2).alignment = { horizontal: 'center' };

    // Col C (3): Receipt No. -> Transaction ID / Number
    r.getCell(3).value = tx.id || tx.transactionId || tx.receiptNumber || '';
    r.getCell(3).alignment = { horizontal: 'center' };

    // Col D (4): Grams -> BLANK (we do not use grams/oz, only dwt)
    r.getCell(4).value = '';

    // Col E (5): Oz -> BLANK (we do not use oz, only dwt)
    r.getCell(5).value = '';

    // Col F (6): Dwt -> Quantity in DWT
    r.getCell(6).value = amountDwt;
    r.getCell(6).numFmt = '#,##0.00';

    // Col G (7): Purity (%)
    r.getCell(7).value = Number(tx.purity || 0) || null;

    // Col H (8): Exchange Rate -> tx.er
    r.getCell(8).value = exchangeRate;
    r.getCell(8).numFmt = '#,##0.00';

    // Col I (9): Price per Oz (USD) -> tx.usRate (US Gold Rate)
    r.getCell(9).value = usRate;
    r.getCell(9).numFmt = '#,##0.00';

    // Col J (10): Gross Value
    r.getCell(10).value = grossVal;
    r.getCell(10).numFmt = '#,##0.00';

    // Col K (11): Royalty
    r.getCell(11).value = royaltyVal;
    r.getCell(11).numFmt = '#,##0.00';

    // Col L (12): Tax
    r.getCell(12).value = taxVal;
    r.getCell(12).numFmt = '#,##0.00';

    // Col M (13): Net Value
    r.getCell(13).value = netVal;
    r.getCell(13).numFmt = '#,##0.00';

    for (let c = 2; c <= 13; c++) {
      const cell = r.getCell(c);
      cell.font = { name: 'Arial', size: 10 };
      cell.border = thinBorder;
    }

    r.height = 19;
    currRow++;
  }

  if (currRow === startRow) {
    currRow++;
  }

  // Total row
  const totalRow = currRow;
  ws.mergeCells(`B${totalRow}:C${totalRow}`);
  const totalLabelCell = ws.getCell(`B${totalRow}`);
  totalLabelCell.value = 'TOTAL';
  totalLabelCell.font = { name: 'Arial', size: 10, bold: true };
  totalLabelCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const lastDataRow = totalRow - 1;
  // D & E remain blank
  ws.getCell(`D${totalRow}`).value = '';
  ws.getCell(`E${totalRow}`).value = '';

  const fCell = ws.getCell(`F${totalRow}`);
  fCell.value = { formula: `SUM(F${startRow}:F${lastDataRow})` };
  fCell.numFmt = '#,##0.00';

  const jCell = ws.getCell(`J${totalRow}`);
  jCell.value = { formula: `SUM(J${startRow}:J${lastDataRow})` };
  jCell.numFmt = '#,##0.00';

  const kCell = ws.getCell(`K${totalRow}`);
  kCell.value = { formula: `SUM(K${startRow}:K${lastDataRow})` };
  kCell.numFmt = '#,##0.00';

  const lCell = ws.getCell(`L${totalRow}`);
  lCell.value = { formula: `SUM(L${startRow}:L${lastDataRow})` };
  lCell.numFmt = '#,##0.00';

  const mCell = ws.getCell(`M${totalRow}`);
  mCell.value = { formula: `SUM(M${startRow}:M${lastDataRow})` };
  mCell.numFmt = '#,##0.00';

  const doubleBottomBorder = {
    top: { style: 'thin' as const, color: { argb: 'FF000000' } },
    bottom: { style: 'double' as const, color: { argb: 'FF000000' } },
    left: { style: 'thin' as const, color: { argb: 'FFA0A0A0' } },
    right: { style: 'thin' as const, color: { argb: 'FFA0A0A0' } }
  };

  const tRow = ws.getRow(totalRow);
  tRow.height = 22;
  for (let c = 2; c <= 13; c++) {
    const cell = tRow.getCell(c);
    cell.font = { name: 'Arial', size: 10, bold: true };
    cell.border = doubleBottomBorder;
  }

  // Column widths
  ws.getColumn(1).width = 4;
  ws.getColumn(2).width = 14;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 12;
  ws.getColumn(5).width = 10;
  ws.getColumn(6).width = 10;
  ws.getColumn(7).width = 12;
  ws.getColumn(8).width = 14;
  ws.getColumn(9).width = 18;
  ws.getColumn(10).width = 16;
  ws.getColumn(11).width = 14;
  ws.getColumn(12).width = 14;
  ws.getColumn(13).width = 16;
}

async function generateXlsxBuffer(payload: any): Promise<Buffer> {
  const customer = payload.customer || {};
  const company = payload.company || {};
  const year = payload.year || new Date().getFullYear();
  const transactions = Array.isArray(payload.transactions) ? payload.transactions : [];

  const workbook = new ExcelJS.Workbook();

  // Group transactions by SD number so each SD gets its own worksheet tab
  const groupedBySd = new Map<string, any[]>();
  for (const tx of transactions) {
    const sdKey = String(tx.sdNumber || '').trim() || 'Unspecified';
    const list = groupedBySd.get(sdKey);
    if (list) {
      list.push(tx);
    } else {
      groupedBySd.set(sdKey, [tx]);
    }
  }

  if (groupedBySd.size === 0) {
    populateSdWorksheet(workbook, 'No. 1', 'N/A', customer, company, year, []);
  } else {
    const sortedSdKeys = Array.from(groupedBySd.keys()).sort((a, b) => {
      if (a === 'Unspecified') return 1;
      if (b === 'Unspecified') return -1;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    });

    const usedSheetNames = new Set<string>();
    for (const sdKey of sortedSdKeys) {
      const sdTransactions = [...(groupedBySd.get(sdKey) || [])].sort(
        (a, b) => parseTransactionDateMs(b.date) - parseTransactionDateMs(a.date)
      );
      const sheetName = makeSafeSheetName(sdKey, usedSheetNames);
      const sdLabel = sdKey === 'Unspecified' ? 'N/A' : sdKey;
      populateSdWorksheet(workbook, sheetName, sdLabel, customer, company, year, sdTransactions);
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const docFormat = payload.format === 'docx' ? 'docx' : 'xlsx';

    let fileBuffer: Buffer;

    if (docFormat === 'docx') {
      let templateBuf: Buffer;
      const templatePath = findTemplatePath('Yearly.docx') || findTemplatePath('yearly.docx');
      if (templatePath && fs.existsSync(templatePath)) {
        templateBuf = fs.readFileSync(templatePath);
      } else {
        templateBuf = Buffer.from(YEARLY_DOCX_BASE64, 'base64');
      }
      fileBuffer = generateDocxBuffer(templateBuf, payload);
    } else {
      fileBuffer = await generateXlsxBuffer(payload);
    }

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
      { error: 'Failed to compile document', details: err?.message || String(err) },
      { status: 500 }
    );
  }
}
