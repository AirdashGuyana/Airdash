import sys
import json
import re
import openpyxl
from datetime import datetime

# Case-insensitive map to match exact case-sensitive Town dropdown list in TABLES_ sheet
VAL_TOWNS = {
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
}

# Map to match exact case-sensitive ID Type dropdown list in TABLES_ sheet
VAL_ID_TYPES = {
    'PASSPORT': 'Passport',
    'ID': 'National ID',
    'DRIVERS': "Driver's Licence"
}

def parse_customer_name(full_name):
    clean = ' '.join(full_name.strip().split())
    if not clean:
        return '', '', ''
    parts = clean.split(' ')
    if len(parts) == 1:
        return parts[0], '', ''
    if len(parts) == 2:
        return parts[0], '', parts[1]
    firstName = parts[0]
    surname = parts[-1]
    otherName = ' '.join(parts[1:-1])
    return firstName, otherName, surname

def parse_address_string(address_str):
    if not address_str:
        return {'lot': '', 'street': '', 'town': '', 'region': ''}
    
    lower = address_str.lower()
    
    # 1. Parse Region
    region = ''
    reg_match = re.search(r'(?:region|reg\.?|r|rg)\s*(\d+)', lower)
    if reg_match:
        region = reg_match.group(1)
        
    # 2. Parse Lot
    lot = ''
    lot_match = re.search(r'(?:lot|l\.?|l#)\s*([a-zA-Z0-9\-/]+)', lower)
    if lot_match:
        lot = lot_match.group(1)
        
    # 3. Parse Town
    town = ''
    towns = list(VAL_TOWNS.keys())
    for t in towns:
        if t in lower:
            town = VAL_TOWNS[t]
            break
            
    # 4. Parse Street (exclude lot, region, or town parts from it)
    parts = [p.strip() for p in address_str.split(',') if p.strip()]
    street_parts = []
    for part in parts:
        part_lower = part.lower()
        if 'lot' in part_lower or 'l#' in part_lower or (lot and lot.lower() in part_lower):
            cleaned = re.sub(r'(?:lot|l\.?|l#)\s*[a-zA-Z0-9\-/]+', '', part, flags=re.IGNORECASE).strip()
            if cleaned:
                street_parts.append(cleaned)
            continue
        if 'region' in part_lower or 'reg' in part_lower or (region and region in part_lower):
            continue
        if town and town.lower() in part_lower:
            continue
        street_parts.append(part)
        
    street = ', '.join(street_parts)
    if not town and len(parts) >= 2:
        # Fallback town selection
        fallback_town = parts[-2].lower() if 'region' in parts[-1].lower() else parts[-1].lower()
        if fallback_town in VAL_TOWNS:
            town = VAL_TOWNS[fallback_town]
        else:
            town = fallback_town.title()
        
    return {
        'lot': lot,
        'street': street,
        'town': town,
        'region': region
    }

def clean_town(parsed_town):
    if not parsed_town:
        return 'Not Applicable'
    clean = parsed_town.strip().lower()
    if clean in VAL_TOWNS:
        return VAL_TOWNS[clean]
    return parsed_town.title()

def clean_id_type(id_type):
    if not id_type:
        return 'National ID'
    clean = id_type.strip().upper()
    if clean in VAL_ID_TYPES:
        return VAL_ID_TYPES[clean]
    return 'National ID'

def parse_date(date_str):
    if not date_str:
        return None
    try:
        if '.' in date_str:
            day, month, year = map(int, date_str.split('.'))
            return datetime(year, month, day)
        dt = datetime.fromisoformat(date_str.replace('Z', '+00:00'))
        return dt
    except Exception:
        try:
            return datetime.strptime(date_str, "%Y-%m-%d")
        except Exception:
            return date_str

def main():
    try:
        # Read JSON input payload from stdin
        input_data = json.loads(sys.stdin.read())
        template_path = input_data['templatePath']
        output_path = input_data['outputPath']
        report_data = input_data['reportData']
        month = input_data['month']
        
        # Load workbook using openpyxl
        wb = openpyxl.load_workbook(template_path)
        sheet = wb['DEALERS IN PRECIOUS MINERALS TR']
        
        # Unpack all transaction items
        all_txs = []
        for item in report_data:
            customer = item['customer']
            for tx in item.get('transactions', []):
                all_txs.append({'tx': tx, 'customer': customer})
                
        # Reporting period formatting
        reporting_period = month
        try:
            parsed_month = datetime.strptime(month, "%B %Y")
            reporting_period = parsed_month.strftime("%m/%Y")
        except Exception:
            pass
            
        N = len(all_txs)
        
        # Write rows
        for i in range(N):
            row_idx = 2 + i
            entry = all_txs[i]
            tx = entry['tx']
            customer = entry['customer']
            
            # Column mapping
            sheet.cell(row=row_idx, column=1, value=str(tx.get('id', '')))
            sheet.cell(row=row_idx, column=2, value=reporting_period)
            
            # Name fields (no forced uppercase)
            first, other, sur = parse_customer_name(customer.get('name', ''))
            sheet.cell(row=row_idx, column=3, value=sur)
            sheet.cell(row=row_idx, column=4, value=first)
            sheet.cell(row=row_idx, column=5, value=other)
            sheet.cell(row=row_idx, column=6, value='')
            
            # Address mapping
            addr_struct = tx.get('addressStructured') or customer.get('addressStructured')
            if addr_struct and addr_struct.get('street') and addr_struct.get('town'):
                lot = addr_struct.get('lot') or ''
                street = addr_struct.get('street') or ''
                town = addr_struct.get('town') or ''
                region = addr_struct.get('region') or ''
            else:
                raw_address = tx.get('address') or customer.get('address') or ''
                parsed_addr = parse_address_string(raw_address)
                lot = parsed_addr['lot']
                street = parsed_addr['street']
                town = parsed_addr['town']
                region = parsed_addr['region']
                
            lot_prefix = f"Lot {lot}, " if lot else ""
            
            # Col G: ADDRESS LINE1 (lot + street - no forced uppercase)
            sheet.cell(row=row_idx, column=7, value=f"{lot_prefix}{street}")
            
            # Col H: ADDRESS LINE2 (Region - e.g. "Region 8")
            sheet.cell(row=row_idx, column=8, value=f"Region {region}" if region else "")
            
            # Col I: TOWN (mapped directly to case-sensitive dropdown options)
            sheet.cell(row=row_idx, column=9, value=clean_town(town))
            
            # Col J: COUNTRY
            sheet.cell(row=row_idx, column=10, value='Guyana')
            
            # Col K: ID TYPE (mapped directly to case-sensitive dropdown options)
            id_type = customer.get('idType') or tx.get('idType')
            sheet.cell(row=row_idx, column=11, value=clean_id_type(id_type))
            
            # Col L: ID COUNTRY OF ISSUE
            sheet.cell(row=row_idx, column=12, value='Guyana')
            
            # Col M: ID NUMBER
            sheet.cell(row=row_idx, column=13, value=str(customer.get('idNumber') or tx.get('idNumber') or ''))
            
            # Col N: DATE OF BIRTH
            sheet.cell(row=row_idx, column=14, value='')
            
            # Col O: TRANSACTION DATE (write native datetime object for Excel formatting)
            sheet.cell(row=row_idx, column=15, value=parse_date(tx.get('date', '')))
            
            # Col P: VEHICLE OR EQUIPMENT REGISTRATION NUMBER
            sheet.cell(row=row_idx, column=16, value='')
            
            # Col Q: PRODUCTION SHEET NUMBER (SD Number)
            sheet.cell(row=row_idx, column=17, value=str(tx.get('sdNumber', '')))
            
            # Col R: TYPE OF TRANSACTION
            sheet.cell(row=row_idx, column=18, value='Purchase')
            
            # Col S: CURRENCY TYPE
            sheet.cell(row=row_idx, column=19, value='GYD')
            
            # Col T: TRANSACTION AMOUNT (write native float value for Excel numeric formatting)
            sheet.cell(row=row_idx, column=20, value=float(tx.get('total', 0)))
            
            # Col U: MODE OF PAYMENT
            sheet.cell(row=row_idx, column=21, value='Cash')
            
            # Col V: NUMBER OF CARATS
            sheet.cell(row=row_idx, column=22, value='')
            
            # Col W: REPORTING ENTITY
            sheet.cell(row=row_idx, column=23, value='Venita Gold Trading')
            
            # Col X: REPORT TYPE
            sheet.cell(row=row_idx, column=24, value='DEALERS IN PRECIOUS STONES & MINERALS - TR')

        # Clean placeholders from row 2+N to 5001
        for row_idx in range(2 + N, 5002):
            sheet.cell(row=row_idx, column=11, value=None)
            sheet.cell(row=row_idx, column=24, value=None)

        wb.save(output_path)
        print("SUCCESS")
    except Exception as e:
        print(f"ERROR: {str(e)}", file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()
