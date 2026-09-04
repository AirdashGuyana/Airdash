import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';

// Helper to parse unstructured address string
function parseAddress(address: string = '') {
  if (!address) return { lot: '', street: '', town: '', region: '' };

  const addressLower = address.toLowerCase();

  // 1. Determine region number
  let region = '';
  const regionRegex = /(?:region|reg\.?|r|rg)\s*(\d+)/i;
  const match = address.match(regionRegex);
  if (match && match[1]) {
    region = match[1];
  }

  // 2. Determine town
  let town = '';
  // Check our known town map first
  const GUYANA_TOWNS_MAP: { [key: string]: { town: string; region: string } } = {
    'mahdia': { town: 'Mahdia', region: '8' },
    'bartica': { town: 'Bartica', region: '7' },
    'linden': { town: 'Linden', region: '10' },
    'georgetown': { town: 'Georgetown', region: '4' },
    'lethem': { town: 'Lethem', region: '9' },
    'mabaruma': { town: 'Mabaruma', region: '1' },
    'anna regina': { town: 'Anna Regina', region: '2' },
    'vreed-en-hoop': { town: 'Vreed-en-Hoop', region: '3' },
    'charity': { town: 'Charity', region: '2' },
    'new amsterdam': { town: 'New Amsterdam', region: '6' },
    'corriverton': { town: 'Corriverton', region: '6' },
    'rose hall': { town: 'Rose Hall', region: '6' },
  };

  let matchedKey = '';
  for (const key of Object.keys(GUYANA_TOWNS_MAP)) {
    if (addressLower.includes(key)) {
      town = GUYANA_TOWNS_MAP[key].town;
      matchedKey = key;
      if (!region) {
        region = GUYANA_TOWNS_MAP[key].region;
      }
      break;
    }
  }

  // Split by comma to help structure fallback
  const parts = address.split(',').map((s) => s.trim());

  // If no town matched from the map, try to get it from the parts
  if (!town) {
    if (parts.length > 2) {
      town = parts[parts.length - 2];
    } else if (parts.length === 2) {
      if (region && parts[1].toLowerCase().includes(region)) {
        town = parts[0];
      } else {
        town = parts[0];
      }
    } else {
      town = parts[0];
    }
  }

  // If no region matched from regex, try to extract last part digits
  if (!region && parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    const digits = lastPart.replace(/\D/g, '');
    if (digits) {
      region = digits;
    }
  }

  // 3. Determine street (exclude town and region parts from it)
  const filteredParts = parts.filter((part) => {
    const partLower = part.toLowerCase();
    if (partLower.includes('region') || partLower.includes('reg') || (region && partLower === region)) {
      return false;
    }
    if (town && partLower.includes(town.toLowerCase())) {
      return false;
    }
    if (matchedKey && partLower.includes(matchedKey)) {
      return false;
    }
    return true;
  });

  const street = filteredParts.join(', ');

  return {
    lot: '',
    street,
    town,
    region,
  };
}

// Helper to parse mining district to its raw number
function parseDistrict(district: string = ''): string {
  if (!district) return '';
  const clean = district.trim().toLowerCase();
  
  // Try to find a standard number digit
  const numMatch = clean.match(/\d+/);
  if (numMatch) return numMatch[0];

  // Try to find Roman numerals mapping
  const romanMap: { [key: string]: string } = {
    'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'v': '5', 'vi': '6',
    'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6'
  };
  
  for (const [roman, num] of Object.entries(romanMap)) {
    if (clean === roman || clean.endsWith(' ' + roman) || clean.endsWith('-' + roman)) {
      return num;
    }
  }

  return '';
}

// Helper to parse dates in different formats (dd.MM.yyyy or ISO/Date string)
function parseDate(dateStr: string = '') {
  if (!dateStr) return new Date();
  try {
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
      const [day, month, year] = dateStr.split('.').map(Number);
      const d = new Date(year, month - 1, day);
      return isNaN(d.getTime()) ? new Date() : d;
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? new Date() : d;
  } catch {
    return new Date();
  }
}

// Helper to copy styles from one row to another
function copyRowStyle(sheet: ExcelJS.Worksheet, srcRowNum: number, destRowNum: number) {
  const srcRow = sheet.getRow(srcRowNum);
  const destRow = sheet.getRow(destRowNum);
  destRow.height = srcRow.height;
  
  // We scan columns 1 to 24 (A to X)
  for (let col = 1; col <= 24; col++) {
    const srcCell = srcRow.getCell(col);
    const destCell = destRow.getCell(col);
    destCell.style = JSON.parse(JSON.stringify(srcCell.style || {}));
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { transactions, extractNumber } = body as { transactions: any[]; extractNumber: string };

    if (!transactions || !Array.isArray(transactions)) {
      return NextResponse.json({ error: 'Invalid or missing transactions list.' }, { status: 400 });
    }

    const templatePath = path.join(process.cwd(), 'excel', 'ggb.xlsx');
    if (!fs.existsSync(templatePath)) {
      return NextResponse.json({ error: 'GGB template file not found in excel/ggb.xlsx' }, { status: 404 });
    }

    // Load template
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(templatePath);
    const sheet = workbook.getWorksheet('Sheet1');

    if (!sheet) {
      return NextResponse.json({ error: 'Sheet1 not found in GGB workbook.' }, { status: 404 });
    }

    // 1. Update Row 2 with custom extract number / date range
    const row2Cell = sheet.getCell('A2');
    // Replace GGB extract reference or append
    if (extractNumber) {
      const prefix = "                                                                                                                    14 DAYS EXTRACT OF TRADERS TRANSACTIONS                NO.";
      row2Cell.value = `${prefix}${extractNumber}`;
    }

    // 2. Populate transaction rows
    const startRow = 9;
    const templateLimit = 39; // Row 39 is the last pre-styled row
    const N = transactions.length;

    // Shift/insert rows if transactions count is larger than 31
    if (N > 31) {
      const extraRowsCount = N - 31;
      // Insert rows at row 40 (before signature block)
      for (let i = 0; i < extraRowsCount; i++) {
        sheet.insertRow(40 + i, []);
        copyRowStyle(sheet, 39, 40 + i);
      }
    }

    // Populate data row by row
    for (let i = 0; i < N; i++) {
      const tx = transactions[i];
      const rNum = startRow + i;
      const row = sheet.getRow(rNum);

      // Col 1 (A): Transaction Date
      const dateCell = row.getCell(1);
      dateCell.value = parseDate(tx.date);
      dateCell.numFmt = 'dd/mm/yyyy';

      // Col 2 (B): Receipt № (using transaction ID)
      row.getCell(2).value = String(tx.id || '');

      // Col 3 (C): Name of Client
      row.getCell(3).value = String(tx.customerName || '').toUpperCase();

      // Col 4 (D): ID/Passport №
      row.getCell(4).value = String(tx.idNumber || '');

      // Col 5 (E): T.I.N NO.
      row.getCell(5).value = String(tx.tin || '');

      // Col 6-9 (F-I): Address parsed
      const addr = parseAddress(tx.address);
      row.getCell(6).value = addr.lot;
      row.getCell(7).value = addr.street;
      row.getCell(8).value = addr.town;
      row.getCell(9).value = addr.region;

      // Col 10 (J): Mining District (number only)
      row.getCell(10).value = parseDistrict(tx.district);

      // Col 11 (K): Source of Gold - Type
      // "SD" if the SD number contains any digit (e.g. "1234", "SD-45A"),
      // blank if it's a word-only value (e.g. "pump", "technician", "punter").
      const sdRaw = String(tx.sdNumber || '').trim();
      const sdHasDigit = /\d/.test(sdRaw);
      row.getCell(11).value = sdHasDigit ? 'SD' : '';

      // Col 12 (L): Source of Gold - License/Equipment Number
      row.getCell(12).value = sdRaw;

      // Col 13 (M): Quantity - Grams (blank per user request)
      row.getCell(13).value = '';

      // Col 14 (N): Quantity - Oz (blank per user request)
      row.getCell(14).value = '';

      // Col 15 (O): Quantity - Dwt
      const dwtCell = row.getCell(15);
      dwtCell.value = Number(Number(tx.amountDwt || 0).toFixed(2));
      dwtCell.numFmt = '#,##0.00';

      // Col 16 (P): Quantity - Grn (blank per user request)
      row.getCell(16).value = '';

      // Col 17 (Q): Price/Fix (this is the US Rate, raw number alone)
      const priceCell = row.getCell(17);
      priceCell.value = tx.usRate ? Number(tx.usRate) : '';
      if (priceCell.style) {
        priceCell.style.numFmt = '';
      }
      priceCell.numFmt = '';

      // Col 18 (R): Pay Out Factor (this is the purity factor, or "SPONGE" if no purity)
      const purityCell = row.getCell(18);
      if (tx.purity) {
        const purityFactor = tx.purity > 1 ? tx.purity / 100 : tx.purity;
        purityCell.value = Number(purityFactor.toFixed(4));
        purityCell.numFmt = '0.0000';
      } else {
        purityCell.value = 'SPONGE';
        purityCell.numFmt = '@';
      }

      // Col 19 (S): Exchange Rate
      const erCell = row.getCell(19);
      erCell.value = Number(Number(tx.er || 0).toFixed(2));
      erCell.numFmt = '#,##0.00';

      // Robust Gross Value determination:
      const amountDwt = Number(tx.amountDwt || 0);
      let grossGYD = 0;
      if (tx.g !== undefined && tx.g !== null && Number(tx.g) > 0) {
        grossGYD = Number(tx.g);
      } else if (amountDwt > 0 && tx.grossDwt && Number(tx.grossDwt) > 0) {
        const gDwt = Number(tx.grossDwt);
        grossGYD = gDwt > 100000 && amountDwt < 5 ? gDwt : (amountDwt * gDwt);
      } else if (tx.grossDwt && Number(tx.grossDwt) > 0) {
        grossGYD = Number(tx.grossDwt);
      } else if (tx.total && Number(tx.total) > 0) {
        grossGYD = Math.round((Number(tx.total) / 0.925) * 100) / 100;
      }

      let royaltyGYD = Number(tx.r || 0);
      if (!royaltyGYD && grossGYD > 0) {
        royaltyGYD = Math.round(grossGYD * 0.05 * 100) / 100;
      }

      let taxGYD = Number(tx.t || 0);
      if (!taxGYD && grossGYD > 0) {
        taxGYD = Math.round(grossGYD * 0.025 * 100) / 100;
      }

      let totalGYD = Number(tx.total || 0);
      if (!totalGYD && grossGYD > 0) {
        totalGYD = Math.round((grossGYD - royaltyGYD - taxGYD) * 100) / 100;
      }

      // Col 20 (T): Gross GYD
      const gCell = row.getCell(20);
      gCell.value = Number(grossGYD.toFixed(2));
      gCell.numFmt = '#,##0.00';

      // Col 21 (U): Royalty GYD
      const rCell = row.getCell(21);
      rCell.value = Number(royaltyGYD.toFixed(2));
      rCell.numFmt = '#,##0.00';

      // Col 22 (V): Tax GYD
      const tCell = row.getCell(22);
      tCell.value = Number(taxGYD.toFixed(2));
      tCell.numFmt = '#,##0.00';

      // Col 23 (W): Total Payment GYD
      const totalCell = row.getCell(23);
      totalCell.value = Number(totalGYD.toFixed(2));
      totalCell.numFmt = '#,##0.00';
      
      row.commit();
    }

    // Write workbook to buffer
    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="ggb_extract.xlsx"',
      },
    });
  } catch (error) {
    console.error('Error generating GGB extract:', error);
    return NextResponse.json({ error: 'Failed to generate Excel file: ' + (error as Error).message }, { status: 500 });
  }
}
