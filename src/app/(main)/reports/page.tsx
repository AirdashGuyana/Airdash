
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
import { format, parse } from 'date-fns';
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

    const reports: { [month: string]: { customer: Customer; monthlyTotal: number }[] } = {};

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
        if (!reports[monthKey]) {
          reports[monthKey] = [];
        }

        let customerReport = reports[monthKey].find(r => r.customer.id === transaction.customerId);

        if (customerReport) {
          customerReport.monthlyTotal += transaction.total;
        } else {
          const customer = customerMap.get(transaction.customerId);
          if (customer) {
            reports[monthKey].push({
              customer: customer,
              monthlyTotal: transaction.total,
            });
          }
        }
      } catch (e) {
        console.error("Could not parse date:", transaction.date, e);
      }
    });

    // Filter and sort each month's report
    for (const month in reports) {
      reports[month] = reports[month]
        .filter(report => report.monthlyTotal > SALES_THRESHOLD)
        .sort((a, b) => b.monthlyTotal - a.monthlyTotal);
    }
    
    // Sort months chronologically
    const sortedMonths = Object.keys(reports).sort((a, b) => {
        return new Date(b).getTime() - new Date(a).getTime();
    });

    const sortedReports: { [month: string]: { customer: Customer; monthlyTotal: number }[] } = {};
    for (const month of sortedMonths) {
        sortedReports[month] = reports[month];
    }


    return sortedReports;
  }, [transactions, customers]);
  
  const handleDownloadPdf = (month: string, reportData: { customer: Customer; monthlyTotal: number }[]) => {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text(`Top Customer Report - ${month}`, 14, 22);

    const tableColumn = ["Account #", "Name", "TIN", "Monthly Total"];
    const tableRows: any[][] = [];

    reportData.forEach(item => {
      const rowData = [
        item.customer.accountNumber,
        toTitleCase(item.customer.name),
        item.customer.tin,
        new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
        }).format(item.monthlyTotal),
      ];
      tableRows.push(rowData);
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 30,
      theme: 'grid',
      styles: {
        halign: 'right',
      },
      headStyles: {
        fillColor: [35, 89, 70],
        halign: 'center'
      },
      columnStyles: {
        1: { halign: 'left' },
        2: { halign: 'left' },
      }
    });

    doc.save(`Top_Customer_Report_${month.replace(' ', '_')}.pdf`);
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
