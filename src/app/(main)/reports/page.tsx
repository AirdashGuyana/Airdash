'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useToast } from '@/hooks/use-toast';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Download, FileSpreadsheet } from 'lucide-react';
import { DataTable } from '@/components/data-table';
import { customerColumns } from '@/components/dashboard/customer-columns';
import { format, parse, isValid } from 'date-fns';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { PricingSheet } from '@/components/pricing-sheet';
import { Badge } from '@/components/ui/badge';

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
  const { user } = useUser();
  const { toast } = useToast();
  const [isDownloadingFiu, setIsDownloadingFiu] = useState<{ [month: string]: boolean }>({});
  const [mobileSearch, setMobileSearch] = useState<{ [month: string]: string }>({});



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
          const fullAddress = `Address: ${item.customer.address}, Guyana`;
          const addressLines = doc.splitTextToSize(fullAddress, doc.internal.pageSize.getWidth() - 30);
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

  const handleDownloadFiuExcel = async (month: string, reportData: any[]) => {
    setIsDownloadingFiu(prev => ({ ...prev, [month]: true }));
    try {
      const response = await fetch('/api/fiu-extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reportData,
          month,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to generate FIU report');
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `FIU_Report_${month.replace(/\s+/g, '_')}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      // Save report download log to Firestore for billing tracking
      if (firestore) {
        try {
          const downloadRef = doc(collection(firestore, 'report_downloads'));
          await setDoc(downloadRef, {
            id: downloadRef.id,
            month,
            createdAt: serverTimestamp(),
            userName: user?.displayName || user?.email || 'System',
            userId: user?.uid || 'unknown'
          });
        } catch (e) {
          console.error("Failed to log report download in billing:", e);
        }
      }

      toast({
        title: 'Excel generated!',
        description: `Successfully prefilled FIU report for ${month}.`
      });
    } catch (error) {
      console.error('FIU generation error:', error);
      toast({
        variant: 'destructive',
        title: 'Generation failed',
        description: (error as Error).message || 'Something went wrong.'
      });
    } finally {
      setIsDownloadingFiu(prev => ({ ...prev, [month]: false }));
    }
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
      {/* Top Header & Pricing Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border border-border/20 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-sm">
        <div>
          <h1 className="text-xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">FIU Compliance Reports</h1>
          <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">High-volume monthly customer thresholds and AML returns.</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20">
            GYD $1,500 / report
          </Badge>
          <PricingSheet highlightCategory="fiu" />
        </div>
      </div>

      <Card className="border-border/40">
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
                  <AccordionItem value={month} key={month} className="border-b border-border/10">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full border-b border-border/10">
                        <AccordionTrigger className="text-base sm:text-lg font-bold flex-1 text-left py-4 hover:no-underline">
                          {month}
                        </AccordionTrigger>
                        <div className="hidden sm:flex gap-2 ml-4 py-2 self-center" onClick={(e) => e.stopPropagation()}>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="rounded-lg text-xs"
                            onClick={() => handleDownloadPdf(month, reportData)}
                          >
                            <Download className="mr-2 h-4 w-4" />
                            Download PDF
                          </Button>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            disabled={isDownloadingFiu[month]}
                            onClick={() => handleDownloadFiuExcel(month, reportData)}
                            className="border-emerald-500/20 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg text-xs"
                          >
                            {isDownloadingFiu[month] ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <FileSpreadsheet className="mr-2 h-4 w-4" />
                            )}
                            FIU Excel
                          </Button>
                        </div>
                      </div>
                      <AccordionContent className="pt-4 space-y-4">
                        {/* Mobile Actions Panel */}
                        <div className="flex sm:hidden gap-2 w-full pb-2">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="flex-1 text-xs rounded-xl h-9"
                            onClick={() => handleDownloadPdf(month, reportData)}
                          >
                            <Download className="mr-1.5 h-3.5 w-3.5" />
                            PDF
                          </Button>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            disabled={isDownloadingFiu[month]}
                            onClick={() => handleDownloadFiuExcel(month, reportData)}
                            className="flex-1 text-xs border-emerald-500/20 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl h-9"
                          >
                            {isDownloadingFiu[month] ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            FIU Excel
                          </Button>
                        </div>

                        {/* Desktop Table View */}
                        <div className="hidden md:block">
                          <DataTable
                            columns={customerColumns}
                            data={reportData.map(r => ({...r.customer, monthlyTotal: r.monthlyTotal}))}
                            filterColumn="name"
                            filterPlaceholder="Filter by name..."
                          />
                        </div>

                        {/* Mobile Cards List View */}
                        <div className="block md:hidden space-y-3 pt-1">
                          <Input
                            placeholder="Filter by name..."
                            value={mobileSearch[month] || ''}
                            onChange={(e) => setMobileSearch(prev => ({ ...prev, [month]: e.target.value }))}
                            className="w-full text-xs font-mono"
                          />
                          
                          {reportData.filter(r => r.customer.name.toLowerCase().includes((mobileSearch[month] || '').toLowerCase())).length === 0 ? (
                            <div className="py-6 text-center rounded-xl bg-zinc-55/50 border border-dashed text-muted-foreground text-xs">
                              No customer match found for "{mobileSearch[month]}".
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {reportData
                                .filter(r => r.customer.name.toLowerCase().includes((mobileSearch[month] || '').toLowerCase()))
                                .map((item) => (
                                  <Card key={item.customer.id} className="border-border/40 p-4 bg-card/60 backdrop-blur-sm shadow-sm flex flex-col gap-2.5">
                                    <div className="flex justify-between items-start pb-2 border-b border-border/10">
                                      <div className="flex flex-col gap-0.5">
                                        <Link href={`/customers/${item.customer.id}`} className="font-extrabold text-xs text-foreground hover:underline uppercase tracking-wide">
                                          {item.customer.name}
                                        </Link>
                                        <span className="text-[10px] text-muted-foreground font-mono">
                                          Acc: {item.customer.accountNumber || 'No Account #'}
                                        </span>
                                      </div>
                                      <span className="font-black text-xs font-mono text-emerald-600 dark:text-emerald-400">
                                        {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(item.monthlyTotal)}
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-[10px] text-muted-foreground font-mono leading-relaxed">
                                      <div>
                                        <span className="font-bold text-foreground">TIN:</span> {item.customer.tin || '—'}
                                      </div>
                                      <div className="text-right truncate" title={item.customer.address || ''}>
                                        <span className="font-bold text-foreground">Addr:</span> {item.customer.address || '—'}
                                      </div>
                                    </div>
                                  </Card>
                                ))
                              }
                            </div>
                          )}
                        </div>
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