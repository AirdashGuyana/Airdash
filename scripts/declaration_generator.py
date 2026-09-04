import sys
import json
import os
import tempfile
import subprocess
from datetime import datetime

# Self-bootstrap python-docx if missing
try:
    import docx
except ImportError:
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "python-docx"])
        import docx
    except Exception as e:
        sys.stderr.write(f"Error bootstrapping python-docx: {str(e)}\n")

# Import openpyxl
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

def format_currency_gyd(val):
    return f"${val:,.2f}"

def find_template_path(filename):
    candidates = [
        os.path.join(os.getcwd(), 'yearly', filename),
        os.path.join(os.path.dirname(__file__), '..', 'yearly', filename),
        os.path.join(os.path.dirname(__file__), 'yearly', filename),
        os.path.join('/Users/bissonsingh/Desktop/venitagoldtrading/yearly', filename),
        os.path.join('/Users/bissonsingh/Desktop/PrimeOS/Yearly', filename),
    ]
    for p in candidates:
        if os.path.exists(p):
            return p
    return None

def update_paragraph(p, text, bold=False, italic=False, font_name='Georgia', size_pt=None, color_rgb=None):
    p.text = ''
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    run.font.name = font_name
    if size_pt:
        run.font.size = docx.shared.Pt(size_pt)
    if color_rgb:
        run.font.color.rgb = color_rgb
    return run

def set_table_cell(cell, text, bold=False, font_name='Georgia', align=docx.enum.text.WD_ALIGN_PARAGRAPH.CENTER):
    cell.text = ''
    p = cell.paragraphs[0]
    p.alignment = align
    if text != '':
        run = p.add_run(str(text))
        run.bold = bold
        run.font.name = font_name

def generate_docx(payload, temp_file_path):
    customer = payload.get("customer", {})
    company = payload.get("company", {})
    year = payload.get("year", datetime.now().year)
    transactions = payload.get("transactions", [])

    # Calculate summary metrics
    total_dwt = 0.0
    total_gross = 0.0
    total_royalty = 0.0
    total_tax = 0.0
    total_net = 0.0

    for tx in transactions:
        amount_dwt = float(tx.get("amountDwt", 0) or 0)
        gross = float(tx.get("grossDwt", 0) or 0)
        total_dwt += amount_dwt
        total_gross += gross
        total_royalty += float(tx.get("r", 0) or 0)
        total_tax += float(tx.get("t", 0) or 0)
        total_net += float(tx.get("total", 0) or 0)

    template_path = find_template_path('Yearly.docx')
    if not template_path:
        template_path = find_template_path('yearly.docx')

    if template_path and os.path.exists(template_path):
        doc = docx.Document(template_path)
    else:
        doc = docx.Document()
        doc.add_paragraph("Declaration Template missing.")

    customer_name = customer.get("name", "").strip() or "Customer"
    customer_address = customer.get("address", "").strip() or "Campbelltown Village"
    company_name = company.get("name", "Venita Gold Trading")
    company_address = company.get("address", "111 Miles Mahdia, Potaro-Siparuni, Guyana")
    company_tin = company.get("tin", "1155846921")
    company_email = company.get("email", "Office@venitagoldtrading.com")
    company_phone = company.get("phone", "592-601-5609")
    signatory_name = company.get("signatory", "Venita Singh")

    today_formatted = datetime.now().strftime("%-d/%B/%Y")

    # If the document has paragraphs from Yearly.docx
    if len(doc.paragraphs) >= 27:
        # P2: Company name
        update_paragraph(doc.paragraphs[2], company_name.upper(), bold=True, font_name='Georgia')
        # P3: Company Address
        update_paragraph(doc.paragraphs[3], company_address, font_name='Georgia')
        # P4: TIN
        update_paragraph(doc.paragraphs[4], f"TIN:{company_tin}", font_name='Georgia')
        # P5: Email
        update_paragraph(doc.paragraphs[5], company_email, font_name='Georgia')
        # P6: Phone
        update_paragraph(doc.paragraphs[6], company_phone, font_name='Georgia')

        # P12: Date of certification
        update_paragraph(doc.paragraphs[12], today_formatted, font_name='Georgia')

        # P13: Customer Name
        update_paragraph(doc.paragraphs[13], customer_name, font_name='Georgia')

        # P14: Customer Address
        update_paragraph(
            doc.paragraphs[14], 
            customer_address, 
            font_name='Georgia', 
            size_pt=10.5, 
            color_rgb=docx.shared.RGBColor(9, 9, 11)
        )

        # P16: Recital statement
        recital_text = (
            f"To whom this may concern, this is to certify that for the year {year}, "
            f"{customer_name} have sold the below stated quantity of burnt raw gold to "
            f"{company_name}, a licenced gold trader of the Guyana Geology & Mines Commission.  "
        )
        update_paragraph(doc.paragraphs[16], recital_text, font_name='Georgia')

        # P18: Deductions note
        update_paragraph(
            doc.paragraphs[18], 
            "The related royalties and taxes stated below were deducted from the gross sale proceeds.", 
            font_name='Georgia'
        )

        # P22: Sincerely,
        update_paragraph(doc.paragraphs[22], "Sincerely,", font_name='Georgia')

        # P24: Signatory Name
        update_paragraph(doc.paragraphs[24], signatory_name, font_name='Georgia')

        # P26: Signature underline
        update_paragraph(doc.paragraphs[26], "_______________________", font_name='Georgia')

    # Update Table 0 if present
    if len(doc.tables) > 0:
        table = doc.tables[0]
        if len(table.rows) >= 3:
            r = table.rows[2]
            
            # Col 0: YEAR
            set_table_cell(r.cells[0], str(year), font_name='Georgia')
            # Col 1: OZS
            set_table_cell(r.cells[1], '', font_name='Georgia')
            # Col 2: OZS (DWT/OZ metric in template)
            dwt_formatted = f"{total_dwt:g}" if round(total_dwt, 2) == round(total_dwt, 4) else f"{total_dwt:,.2f}"
            set_table_cell(r.cells[2], dwt_formatted, font_name='Georgia')
            # Col 3: DWTS
            set_table_cell(r.cells[3], dwt_formatted, font_name='Georgia')
            # Col 4: GRNS
            set_table_cell(r.cells[4], '', font_name='Georgia')
            # Col 5: GROSS AMOUNT ($)
            gross_formatted = f"{total_gross:g}" if round(total_gross, 2) == round(total_gross, 0) else f"{total_gross:,.2f}"
            set_table_cell(r.cells[5], gross_formatted, font_name='Georgia')
            # Col 6: ROYALTIES PAID ($)
            royalty_formatted = f"{total_royalty:g}" if round(total_royalty, 2) == round(total_royalty, 0) else f"{total_royalty:,.2f}"
            set_table_cell(r.cells[6], royalty_formatted, font_name='Georgia')
            # Col 7: TAXES PAID ($)
            tax_formatted = f"{total_tax:g}" if round(total_tax, 2) == round(total_tax, 0) else f"{total_tax:,.2f}"
            set_table_cell(r.cells[7], tax_formatted, font_name='Georgia')

    doc.save(temp_file_path)

def generate_xlsx(payload, temp_file_path):
    customer = payload.get("customer", {})
    company = payload.get("company", {})
    year = payload.get("year", datetime.now().year)
    transactions = payload.get("transactions", [])

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = f"No. 1"

    # Styling definitions matching GGB yearly format
    bold_font = Font(name="Arial", size=10, bold=True)
    normal_font = Font(name="Arial", size=10)
    title_font = Font(name="Arial", size=12, bold=True)
    header_font = Font(name="Arial", size=10, bold=True)
    
    thin_border = Border(
        left=Side(style='thin', color='A0A0A0'),
        right=Side(style='thin', color='A0A0A0'),
        top=Side(style='thin', color='A0A0A0'),
        bottom=Side(style='thin', color='A0A0A0')
    )
    double_bottom_border = Border(
        top=Side(style='thin', color='000000'),
        bottom=Side(style='double', color='000000'),
        left=Side(style='thin', color='A0A0A0'),
        right=Side(style='thin', color='A0A0A0')
    )

    # 1. Header Information
    ws['B1'] = "GUYANA GOLD BOARD"
    ws['B1'].font = title_font
    ws['B1'].alignment = Alignment(horizontal="center")
    ws.merge_cells('B1:M1')

    ws['B2'] = "Name of Customer: …....................................................."
    ws['B2'].font = normal_font
    ws['D2'] = customer.get("name", "N/A")
    ws['D2'].font = bold_font

    ws['B3'] = "Reporting Period: …........................................................"
    ws['B3'].font = normal_font
    ws['D3'] = year
    ws['D3'].font = bold_font

    ws['B4'] = "Entity sold at: ….............................................................."
    ws['B4'].font = normal_font
    ws['D4'] = company.get("name", "Venita Gold Trading")
    ws['D4'].font = bold_font

    ws['I4'] = "T.I.N NO: …......................................"
    ws['I4'].font = normal_font
    ws['K4'] = customer.get("tin", "N/A")
    ws['K4'].font = bold_font

    # 2. Table Headers (Rows 5 and 6)
    ws['B5'] = "Date"
    ws['C5'] = "Receipt No."
    ws['D5'] = "Quantity"
    ws['G5'] = "Purity (%)"
    ws['H5'] = "Exchange Rate"
    ws['I5'] = "Price per Oz (USD)"
    ws['J5'] = "Gross Value"
    ws['K5'] = "Royalty"
    ws['L5'] = "Tax"
    ws['M5'] = "Net Value"

    ws['D6'] = "Grams"
    ws['E6'] = "Oz"
    ws['F6'] = "Dwt"

    # Merge header cells
    ws.merge_cells('B5:B6')
    ws.merge_cells('C5:C6')
    ws.merge_cells('D5:F5')
    ws.merge_cells('G5:G6')
    ws.merge_cells('H5:H6')
    ws.merge_cells('I5:I6')
    ws.merge_cells('J5:J6')
    ws.merge_cells('K5:K6')
    ws.merge_cells('L5:L6')
    ws.merge_cells('M5:M6')

    for r in range(5, 7):
        for c in range(2, 14):
            cell = ws.cell(r, c)
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = thin_border

    ws.row_dimensions[5].height = 20
    ws.row_dimensions[6].height = 20

    # 3. Populate Transactions
    start_row = 7
    current_row = start_row

    for tx in transactions:
        ws.cell(row=current_row, column=2, value=tx.get("date", "")).alignment = Alignment(horizontal="center")
        # Receipt No. (Col C / 3) -> tx.id (Transaction ID / Number)
        ws.cell(row=current_row, column=3, value=str(tx.get("id") or tx.get("transactionId") or "")).alignment = Alignment(horizontal="center")
        
        # Quantity columns
        amount_dwt = float(tx.get("amountDwt", 0) or 0)
        ws.cell(row=current_row, column=4, value=round(amount_dwt * 1.55517, 2)).number_format = '#,##0.00'
        ws.cell(row=current_row, column=5, value=round(amount_dwt / 20.0, 3)).number_format = '#,##0.000'
        ws.cell(row=current_row, column=6, value=amount_dwt).number_format = '#,##0.00'
        
        # Financial metrics
        exchange_rate = float(tx.get("er", 0) or tx.get("exchangeRate", 210.0) or 210.0)
        us_rate = float(tx.get("usRate", 0) or tx.get("usdRate", 0) or tx.get("pricePerOzUsd", 0) or 0)
        ws.cell(row=current_row, column=7, value=float(tx.get("purity", 0) or 0) or None)
        ws.cell(row=current_row, column=8, value=exchange_rate).number_format = '#,##0.00'
        ws.cell(row=current_row, column=9, value=us_rate).number_format = '#,##0.00'
        ws.cell(row=current_row, column=10, value=float(tx.get("grossDwt", 0) or 0)).number_format = '#,##0.00'
        ws.cell(row=current_row, column=11, value=float(tx.get("r", 0) or 0)).number_format = '#,##0.00'
        ws.cell(row=current_row, column=12, value=float(tx.get("t", 0) or 0)).number_format = '#,##0.00'
        ws.cell(row=current_row, column=13, value=float(tx.get("total", 0) or 0)).number_format = '#,##0.00'

        for col_idx in range(2, 14):
            c = ws.cell(row=current_row, column=col_idx)
            c.font = normal_font
            c.border = thin_border
        
        ws.row_dimensions[current_row].height = 19
        current_row += 1

    if current_row == start_row:
        current_row += 1

    # 4. Total Row
    total_row = current_row
    ws.cell(row=total_row, column=2, value="TOTAL")
    ws.merge_cells(start_row=total_row, start_column=2, end_row=total_row, end_column=3)
    ws.cell(row=total_row, column=2).alignment = Alignment(horizontal="center", vertical="center")

    last_data_row = total_row - 1
    ws.cell(row=total_row, column=4, value=f"=SUM(D{start_row}:D{last_data_row})").number_format = '#,##0.00'
    ws.cell(row=total_row, column=5, value=f"=SUM(E{start_row}:E{last_data_row})").number_format = '#,##0.000'
    ws.cell(row=total_row, column=6, value=f"=SUM(F{start_row}:F{last_data_row})").number_format = '#,##0.00'
    ws.cell(row=total_row, column=10, value=f"=SUM(J{start_row}:J{last_data_row})").number_format = '#,##0.00'
    ws.cell(row=total_row, column=11, value=f"=SUM(K{start_row}:K{last_data_row})").number_format = '#,##0.00'
    ws.cell(row=total_row, column=12, value=f"=SUM(L{start_row}:L{last_data_row})").number_format = '#,##0.00'
    ws.cell(row=total_row, column=13, value=f"=SUM(M{start_row}:M{last_data_row})").number_format = '#,##0.00'

    for col_idx in range(2, 14):
        c = ws.cell(row=total_row, column=col_idx)
        c.font = bold_font
        c.border = double_bottom_border

    ws.row_dimensions[total_row].height = 22

    # Column widths
    ws.column_dimensions['A'].width = 4
    ws.column_dimensions['B'].width = 14
    ws.column_dimensions['C'].width = 14
    ws.column_dimensions['D'].width = 12
    ws.column_dimensions['E'].width = 10
    ws.column_dimensions['F'].width = 10
    ws.column_dimensions['G'].width = 12
    ws.column_dimensions['H'].width = 14
    ws.column_dimensions['I'].width = 18
    ws.column_dimensions['J'].width = 16
    ws.column_dimensions['K'].width = 14
    ws.column_dimensions['L'].width = 14
    ws.column_dimensions['M'].width = 16

    wb.save(temp_file_path)

def main():
    try:
        input_data = sys.stdin.read()
        payload = json.loads(input_data)
        doc_format = payload.get("format", "xlsx")

        fd, temp_file_path = tempfile.mkstemp()
        os.close(fd)

        try:
            if doc_format == "docx":
                generate_docx(payload, temp_file_path)
            else:
                generate_xlsx(payload, temp_file_path)

            with open(temp_file_path, "rb") as f:
                sys.stdout.buffer.write(f.read())
                sys.stdout.buffer.flush()
        finally:
            if os.path.exists(temp_file_path):
                os.remove(temp_file_path)

    except Exception as e:
        sys.stderr.write(f"Script Error: {str(e)}\n")
        sys.exit(1)

if __name__ == "__main__":
    main()
