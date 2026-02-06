
'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Download } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { customerColumns } from '@/components/dashboard/customer-columns';
import { format, parse, isValid } from 'date-fns';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Button } from '@/components/ui/button';

const SALES_THRESHOLD = 2000000;

const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};


export default function ReportsPage() {
  const firestore = useFirestore();

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(
    useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore])
  );

  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(
    useMemoFirebase(() => firestore ? collection(firestore, 'transactions') : null, [firestore])
  );

  const monthlyReports = useMemo(() => {
    if (!transactions || !customers) return {};

    // Intermediate structure to group by month and customer
    const monthlyCustomerTotals: { 
        [month: string]: { 
            [customerId: string]: { customer: Customer; total: number; transactions: Transaction[] } 
        } 
    } = {};

    const customerMap = new Map(customers.map(c => [c.id, c]));

    transactions.forEach(transaction => {
      try {
        let transactionDate: Date;
        if (transaction.date.includes('.')) {
          transactionDate = parse(transaction.date, 'dd.MM.yyyy', new Date());
        } else {
          transactionDate = new Date(transaction.date);
        }

        if (isNaN(transactionDate.getTime())) return;

        const monthKey = format(transactionDate, 'MMMM yyyy');
        if (!monthlyCustomerTotals[monthKey]) {
          monthlyCustomerTotals[monthKey] = {};
        }
        
        const customer = customerMap.get(transaction.customerId);
        if (!customer) return;

        if (!monthlyCustomerTotals[monthKey][transaction.customerId]) {
          monthlyCustomerTotals[monthKey][transaction.customerId] = {
            customer,
            total: 0,
            transactions: []
          };
        }
        
        monthlyCustomerTotals[monthKey][transaction.customerId].total += transaction.total;
        monthlyCustomerTotals[monthKey][transaction.customerId].transactions.push(transaction);

      } catch (e) {
        console.error("Could not parse date:", transaction.date, e);
      }
    });

    // Final reports structure
    const reports: { [month: string]: { customer: Customer; monthlyTotal: number; transactions: Transaction[] }[] } = {};
    
    // Filter, sort, and restructure the data
    for (const month in monthlyCustomerTotals) {
      const customerReports = Object.values(monthlyCustomerTotals[month])
        .map(data => ({
          customer: data.customer,
          monthlyTotal: data.total,
          transactions: data.transactions,
        }))
        .filter(report => report.monthlyTotal > SALES_THRESHOLD)
        .sort((a, b) => b.monthlyTotal - a.monthlyTotal);

      if (customerReports.length > 0) {
        reports[month] = customerReports;
      }
    }
    
    // Sort months chronologically
    const sortedMonths = Object.keys(reports).sort((a, b) => {
        return new Date(b).getTime() - new Date(a).getTime();
    });

    const sortedReports: { [month: string]: { customer: Customer; monthlyTotal: number; transactions: Transaction[] }[] } = {};
    for (const month of sortedMonths) {
        sortedReports[month] = reports[month];
    }

    return sortedReports;
  }, [transactions, customers]);
  
  const handleDownloadPdf = (month: string, reportData: { customer: Customer; monthlyTotal: number; transactions: Transaction[] }[]) => {
    const doc = new jsPDF();
    let finalY = 22; // Initial Y position

    doc.setFontSize(18);
    doc.text(`Top Customer Report - ${month}`, 14, finalY);
    finalY += 10;
    
    doc.setFontSize(10);
    doc.text(`Generated on: ${format(new Date(), 'd MMM yyyy, h:mm a')}`, 14, finalY);
    finalY += 10;

    reportData.forEach((item, index) => {
        if (index > 0) {
            doc.addPage();
            finalY = 22;
        }

        // Customer Summary
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(`Customer: ${toTitleCase(item.customer.name)}`, 14, finalY);
        finalY += 7;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        
        const col1x = 14;
        const col2x = 80;

        doc.text(`Account #: ${item.customer.accountNumber || 'N/A'}`, col1x, finalY);
        doc.text(`TIN: ${item.customer.tin || 'N/A'}`, col2x, finalY);
        finalY += 5;
        
        doc.text(`${item.customer.idType}: ${item.customer.idNumber}`, col1x, finalY);
        if (item.customer.phoneNumber) {
          doc.text(`Phone: ${item.customer.phoneNumber}`, col2x, finalY);
        }
        finalY += 5;
        
        if (item.customer.address) {
          const addressLines = doc.splitTextToSize(`Address: ${item.customer.address}`, doc.internal.pageSize.getWidth() - 30);
          doc.text(addressLines, col1x, finalY);
          finalY += (addressLines.length * 4);
        }
        
        finalY += 2; // small gap
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text(`Total for ${month}: ${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(item.monthlyTotal)}`, col1x, finalY);
        finalY += 10;

        // Transactions Table
        const tableColumn = [
            "Date", "SD#", "District", "Amount DWT", "Gross DWT", "Total", "Purity (%)", "US Rate", "Wet W.", "Dry W.", "Before Smelt"
        ];
        const tableRows: any[][] = [];
        
        const safeParseDate = (dateStr: string): Date | null => {
            if (!dateStr) return null;
            try {
                let date: Date;
                if (dateStr.includes('.')) {
                    date = parse(dateStr, 'dd.MM.yyyy', new Date());
                } else {
                    date = new Date(dateStr);
                }
                return isValid(date) ? date : null;
            } catch {
                return null;
            }
        };

        item.transactions.sort((a, b) => {
            const dateA = safeParseDate(a.date);
            const dateB = safeParseDate(b.date);
            if (!dateA || !dateB) return 0;
            return dateA.getTime() - dateB.getTime();
        }).forEach(tx => {
            const txDate = safeParseDate(tx.date);
            const rowData = [
                txDate ? format(txDate, 'dd/MM/yy HH:mm') : tx.date,
                tx.sdNumber,
                tx.district,
                (tx.amountDwt ?? 0).toFixed(2),
                (tx.grossDwt ?? 0).toFixed(2),
                (tx.total ?? 0).toFixed(2),
                tx.purity?.toFixed(2) || '-',
                (tx.usRate ?? 0).toFixed(2),
                tx.wetWeight?.toFixed(2) || '-',
                tx.dryWeight?.toFixed(2) || '-',
                tx.beforeSmelt?.toFixed(2) || '-',
            ];
            tableRows.push(rowData);
        });

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: finalY,
            theme: 'grid',
            headStyles: { fillColor: [35, 89, 70], fontSize: 8 },
            styles: {
              fontSize: 7,
              cellPadding: 1.5,
            },
            columnStyles: {
              3: { halign: 'right' },
              4: { halign: 'right' },
              5: { halign: 'right' },
              6: { halign: 'right' },
              7: { halign: 'right' },
              8: { halign: 'right' },
              9: { halign: 'right' },
              10: { halign: 'right' },
            }
        });
    });

    doc.save(`Top_Customer_Report_${month.replace(' ', '_')}_Detailed.pdf`);
  };


  const isLoading = areCustomersLoading || areTransactionsLoading;

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Monthly Reports</h1>
      <Card>
        <CardHeader>
          <CardTitle>Top Customer Reports</CardTitle>
          <CardDescription>
            Historical list of customers with total sales over {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(SALES_THRESHOLD)} per month.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {Object.keys(monthlyReports).length > 0 ? (
            <Accordion type="single" collapsible className="w-full">
              {Object.entries(monthlyReports).map(([month, reportData]) => (
                  reportData.length > 0 && (
                  <AccordionItem value={month} key={month}>
                      <div className="flex items-center w-full">
                        <AccordionTrigger className="text-lg font-medium flex-1">
                          {month}
                        </AccordionTrigger>
                        <Button variant="outline" size="sm" onClick={() => handleDownloadPdf(month, reportData)} className="ml-4">
                          <Download className="mr-2 h-4 w-4" />
                          Download PDF
                        </Button>
                      </div>
                      <AccordionContent>
                        <DataTable
                          columns={customerColumns}
                          data={reportData.map(r => ({...r.customer, monthlyTotal: r.monthlyTotal}))}
                          filterColumn="name"
                          filterPlaceholder="Filter by name..."
                        />
                      </AccordionContent>
                  </AccordionItem>
                  )
              ))}
            </Accordion>
          ) : (
            <div className="text-center py-10">
              <p className="text-muted-foreground">No reports available.</p>
              <p className="text-sm text-muted-foreground">No customers have exceeded the sales threshold in any month.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
