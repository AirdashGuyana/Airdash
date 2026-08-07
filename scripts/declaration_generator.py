import sys
import json
import os
import tempfile
import subprocess

# Self-bootstrap python-docx if missing
try:
    import docx
except ImportError:
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "python-docx"])
        import docx
    except Exception as e:
        # Fallback to outputting error if bootstrap fails
        sys.stderr.write(f"Error bootstrapping python-docx: {str(e)}\n")

# Import openpyxl
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

def format_currency_gyd(val):
    return f"${val:,.2f}"

def generate_docx(payload, temp_file_path):
    from docx import Document
    from docx.shared import Inches, Pt, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import parse_xml
    from docx.oxml.ns import nsdecls

    customer = payload.get("customer", {})
    company = payload.get("company", {})
    year = payload.get("year", 2026)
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

    doc = Document()

    # Page Margins
    for section in doc.sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.left_margin = Inches(1)
        section.right_margin = Inches(1)

    # 1. Company Letterhead Header
    header_p = doc.add_paragraph()
    header_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    header_run1 = header_p.add_run(company.get("name", "VENITA GOLD TRADING").upper() + "\n")
    header_run1.bold = True
    header_run1.font.size = Pt(16)
    header_run1.font.name = "Arial"
    header_run1.font.color.rgb = RGBColor(180, 140, 20) # Golden shade

    header_run2 = header_p.add_run(company.get("address", "Guyana, South America") + "\n")
    header_run2.font.size = Pt(9.5)
    header_run2.font.name = "Arial"
    header_run2.font.color.rgb = RGBColor(100, 100, 100)

    header_p.add_run("*" * 60 + "\n").font.color.rgb = RGBColor(220, 220, 220)

    # 2. Document Title
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_run = title_p.add_run("\nYEARLY INCOME & TAX DECLARATION\n")
    title_run.bold = True
    title_run.font.size = Pt(14)
    title_run.font.name = "Arial"
    title_run.font.color.rgb = RGBColor(30, 30, 30)

    # 3. Recital Paragraph
    recital_p = doc.add_paragraph()
    recital_p.paragraph_format.line_spacing = 1.3
    recital_p.paragraph_format.space_after = Pt(12)
    
    p1 = recital_p.add_run("This is to certify that ")
    p1.font.size = Pt(11)
    p1.font.name = "Arial"

    p2 = recital_p.add_run(customer.get("name", "").upper())
    p2.bold = True
    p2.font.size = Pt(11)
    p2.font.name = "Arial"

    p3 = recital_p.add_run(", holding Tax Identification Number (TIN): ")
    p3.font.size = Pt(11)
    p3.font.name = "Arial"

    p4 = recital_p.add_run(customer.get("tin", "N/A"))
    p4.bold = True
    p4.font.size = Pt(11)
    p4.font.name = "Arial"

    p5 = recital_p.add_run(f" and Identification: {customer.get('idType', 'ID')}: ")
    p5.font.size = Pt(11)
    p5.font.name = "Arial"

    p6 = recital_p.add_run(customer.get("idNumber", "N/A"))
    p6.bold = True
    p6.font.size = Pt(11)
    p6.font.name = "Arial"

    p7 = recital_p.add_run(f", has conducted gold purchase transactions with {company.get('name', 'Venita Gold Trading')} during the calendar year ")
    p7.font.size = Pt(11)
    p7.font.name = "Arial"

    p8 = recital_p.add_run(str(year))
    p8.bold = True
    p8.font.size = Pt(11)
    p8.font.name = "Arial"

    p9 = recital_p.add_run(". The aggregated transaction metrics, including royalties and taxes deducted, are compiled below:")
    p9.font.size = Pt(11)
    p9.font.name = "Arial"

    # 4. Consolidated Summary Table
    table = doc.add_table(rows=6, cols=2)
    table.style = 'Light Shading Accent 1'

    headers = [
        ("Statement Parameter", "Aggregated Value"),
        ("Total Gold Volume Supplied", f"{total_dwt:,.2f} dwt ({total_dwt * 1.55517:,.2f} g)"),
        ("Gross Sales Payout (G$)", format_currency_gyd(total_gross)),
        ("Royalty Tax Deducted (5.0%)", format_currency_gyd(total_royalty)),
        ("Withholding Income Tax Deducted (2.5%)", format_currency_gyd(total_tax)),
        ("Net Income Received (G$)", format_currency_gyd(total_net))
    ]

    for idx, (param, val) in enumerate(headers):
        row = table.rows[idx]
        row.cells[0].text = param
        row.cells[1].text = val
        
        # Style table columns
        for cell_idx, cell in enumerate(row.cells):
            cell.width = Inches(3.2)
            # Make header row bold & styled
            if idx == 0:
                cell.paragraphs[0].runs[0].font.bold = True
                cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
                # Set soft gray background shading
                shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="D3D3D3"/>')
                cell._tc.get_or_add_tcPr().append(shading_elm)
            elif idx == 5:
                # Bold total row
                cell.paragraphs[0].runs[0].font.bold = True
                shd_total = parse_xml(f'<w:shd {nsdecls("w")} w:fill="F5F5F5"/>')
                cell._tc.get_or_add_tcPr().append(shd_total)

    # Spacing
    doc.add_paragraph("\n")

    # 5. Certification Note
    note_p = doc.add_paragraph()
    note_run = note_p.add_run("This declaration is issued upon request of the gold seller for declaration of earnings and taxes paid. This certification is valid for submission to the Guyana Revenue Authority (GRA) and any relevant regulatory commission.")
    note_run.italic = True
    note_run.font.size = Pt(9.5)
    note_run.font.name = "Arial"
    note_run.font.color.rgb = RGBColor(80, 80, 80)

    # 6. Signature blocks
    sig_p = doc.add_paragraph("\n\n\n")
    sig_p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    # Add space and signature lines
    sig_table = doc.add_table(rows=1, cols=2)
    sig_table.autofit = False
    
    # MD Signature
    cell_md = sig_table.rows[0].cells[0]
    cell_md.width = Inches(3.2)
    p_md = cell_md.paragraphs[0]
    p_md.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run_md = p_md.add_run("_________________________\nManaging Director\n" + company.get("name", "Venita Gold Trading"))
    run_md.font.size = Pt(10)
    run_md.font.name = "Arial"

    # Date
    cell_date = sig_table.rows[0].cells[1]
    cell_date.width = Inches(3.2)
    p_date = cell_date.paragraphs[0]
    p_date.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run_date = p_date.add_run("_________________________\nDate of Certification")
    run_date.font.size = Pt(10)
    run_date.font.name = "Arial"

    doc.save(temp_file_path)

def generate_xlsx(payload, temp_file_path):
    customer = payload.get("customer", {})
    company = payload.get("company", {})
    year = payload.get("year", 2026)
    transactions = payload.get("transactions", [])

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = f"Declaration {year}"

    # Visual Styles
    header_fill = PatternFill(start_color="10b981", end_color="10b981", fill_type="solid") # Emerald Theme
    total_fill = PatternFill(start_color="f3f4f6", end_color="f3f4f6", fill_type="solid")
    accent_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    bold_font = Font(name="Segoe UI", size=11, bold=True)
    normal_font = Font(name="Segoe UI", size=10)
    title_font = Font(name="Segoe UI", size=16, bold=True, color="10b981")
    
    thin_border = Border(
        left=Side(style='thin', color='E5E7EB'),
        right=Side(style='thin', color='E5E7EB'),
        top=Side(style='thin', color='E5E7EB'),
        bottom=Side(style='thin', color='E5E7EB')
    )
    double_bottom_border = Border(
        top=Side(style='thin', color='111827'),
        bottom=Side(style='double', color='111827')
    )

    # 1. Title Block
    ws['A1'] = f"{company.get('name', 'VENITA GOLD TRADING').upper()}"
    ws['A1'].font = title_font
    ws['A2'] = f"Yearly Transactions Statement - Calendar Year {year}"
    ws['A2'].font = Font(name="Segoe UI", size=12, italic=True)

    # 2. Customer Metadata
    ws['A4'] = "Customer Name:"
    ws['A4'].font = bold_font
    ws['B4'] = customer.get("name", "N/A")
    ws['B4'].font = normal_font

    ws['A5'] = "Tax Identification Number (TIN):"
    ws['A5'].font = bold_font
    ws['B5'] = customer.get("tin", "N/A")
    ws['B5'].font = normal_font

    ws['D4'] = "Identification:"
    ws['D4'].font = bold_font
    ws['E4'] = f"{customer.get('idType', 'ID')}: {customer.get('idNumber', 'N/A')}"
    ws['E4'].font = normal_font

    ws['D5'] = "Address:"
    ws['D5'].font = bold_font
    ws['E5'] = f"{customer.get('address', 'N/A')}"
    ws['E5'].font = normal_font

    # 3. Table Headers
    headers = [
        "Date", "SD Number", "District", "Location", 
        "Weight (DWT)", "Gross Value (G$)", "Royalty (5%)", "Tax (2.5%)", "Net Payout (G$)"
    ]
    
    start_row = 8
    for col_idx, h in enumerate(headers, 1):
        cell = ws.cell(row=start_row, column=col_idx, value=h)
        cell.fill = header_fill
        cell.font = accent_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = thin_border
    
    # Set Row height for headers
    ws.row_dimensions[start_row].height = 25

    # 4. Populate Transactions
    current_row = start_row + 1
    for tx in transactions:
        ws.cell(row=current_row, column=1, value=tx.get("date", "")).alignment = Alignment(horizontal="center")
        ws.cell(row=current_row, column=2, value=tx.get("sdNumber", "")).alignment = Alignment(horizontal="center")
        ws.cell(row=current_row, column=3, value=tx.get("district", ""))
        ws.cell(row=current_row, column=4, value=tx.get("location", ""))
        
        # Numbers
        ws.cell(row=current_row, column=5, value=float(tx.get("amountDwt", 0) or 0)).number_format = '#,##0.00'
        ws.cell(row=current_row, column=6, value=float(tx.get("grossDwt", 0) or 0)).number_format = '$#,##0.00'
        ws.cell(row=current_row, column=7, value=float(tx.get("r", 0) or 0)).number_format = '$#,##0.00'
        ws.cell(row=current_row, column=8, value=float(tx.get("t", 0) or 0)).number_format = '$#,##0.00'
        ws.cell(row=current_row, column=9, value=float(tx.get("total", 0) or 0)).number_format = '$#,##0.00'

        for col_idx in range(1, 10):
            c = ws.cell(row=current_row, column=col_idx)
            c.font = normal_font
            c.border = thin_border
        
        ws.row_dimensions[current_row].height = 20
        current_row += 1

    # 5. Summary / Total Row
    ws.cell(row=current_row, column=1, value="TOTALS")
    ws.cell(row=current_row, column=1).font = bold_font
    ws.cell(row=current_row, column=1).alignment = Alignment(horizontal="center")

    # Sum formulas
    ws.cell(row=current_row, column=5, value=f"=SUM(E9:E{current_row-1})").number_format = '#,##0.00'
    ws.cell(row=current_row, column=6, value=f"=SUM(F9:F{current_row-1})").number_format = '$#,##0.00'
    ws.cell(row=current_row, column=7, value=f"=SUM(G9:G{current_row-1})").number_format = '$#,##0.00'
    ws.cell(row=current_row, column=8, value=f"=SUM(H9:H{current_row-1})").number_format = '$#,##0.00'
    ws.cell(row=current_row, column=9, value=f"=SUM(I9:I{current_row-1})").number_format = '$#,##0.00'

    for col_idx in range(1, 10):
        c = ws.cell(row=current_row, column=col_idx)
        c.font = bold_font
        c.fill = total_fill
        c.border = double_bottom_border

    ws.row_dimensions[current_row].height = 22

    # 6. Auto-fit columns
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            val_str = str(cell.value or "")
            # Skip sum formulas in length calculations
            if val_str.startswith("="):
                max_len = max(max_len, 12)
            else:
                max_len = max(max_len, len(val_str))
        ws.column_dimensions[col_letter].width = max(max_len + 3, 11)

    wb.save(temp_file_path)

def main():
    try:
        # Load stdin arguments
        input_data = sys.stdin.read()
        payload = json.loads(input_data)
        
        doc_format = payload.get("format", "xlsx")

        # Set up a secure temporary file
        fd, temp_file_path = tempfile.mkstemp()
        os.close(fd)

        try:
            if doc_format == "docx":
                generate_docx(payload, temp_file_path)
            else:
                generate_xlsx(payload, temp_file_path)

            # Dump binary output directly to stdout
            with open(temp_file_path, "rb") as f:
                sys.stdout.buffer.write(f.read())
                sys.stdout.buffer.flush()
        finally:
            # Clean up temp file
            if os.path.exists(temp_file_path):
                os.remove(temp_file_path)

    except Exception as e:
        sys.stderr.write(f"Script Error: {str(e)}\n")
        sys.exit(1)

if __name__ == "__main__":
    main()
