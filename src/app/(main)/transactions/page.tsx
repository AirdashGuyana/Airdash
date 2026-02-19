

'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Printer, MoreHorizontal, Trash2, Download, ChevronsUpDown } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, serverTimestamp, addDoc, updateDoc, doc, arrayUnion, setDoc, query } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser, useDoc } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import Link from 'next/link';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Separator } from '@/components/ui/separator';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Input } from '@/components/ui/input';
import { format, parse, isValid } from 'date-fns';
import { useRouter } from 'next/navigation';
import { AdvancedTransactionForm } from '@/components/transactions/advanced-form';
import { SimplifiedTransactionForm } from '@/components/transactions/simplified-form';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { logActivity } from '@/lib/activity-log';


const toTitleCase = (str: string) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

const DeleteTransactionAction = ({ transactionId, customerName }: { transactionId: string; customerName: string }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleDelete = () => {
    if (!firestore || !user) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not perform action.',
      });
      return;
    }
    const transactionDocRef = doc(firestore, 'transactions', transactionId);
    deleteDocumentNonBlocking(transactionDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Transaction',
      entityId: transactionId,
      details: `Deleted transaction for ${customerName}`,
    });

    toast({
      title: 'Transaction Deleted',
      description: `Successfully deleted transaction.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete this transaction record.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const TransactionActions = ({ transaction, customers, companyProfile }: { transaction: Transaction, customers: Customer[] | null, companyProfile: CompanyProfile | null }) => {
  const router = useRouter();
  const { toast } = useToast();
  
  const handleDownloadPdf = async () => {
    if (!customers || !companyProfile) {
        toast({ variant: "destructive", title: "Error", description: "Data not ready for PDF generation." });
        return;
    }
    const customer = customers.find(c => c.id === transaction.customerId);
    if (!customer) {
        toast({ variant: "destructive", title: "Error", description: "Customer for transaction not found." });
        return;
    }

    const doc = new jsPDF();
    const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'N/A';
        try {
            let date: Date;
            if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }
            if (!isValid(date)) {
                return dateStr;
            }
            return format(date, 'd MMMM yyyy, h:mm a');
        } catch { return dateStr; }
    };

    const page_width = doc.internal.pageSize.getWidth();
    const page_center = page_width / 2;
    let y = 15;

    // --- Header ---
    if (companyProfile.logoUrl) {
        try {
            const response = await fetch(companyProfile.logoUrl);
            const blob = await response.blob();
            const reader = new FileReader();
            await new Promise<void>((resolve, reject) => {
                reader.onload = () => resolve();
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
            const imgData = reader.result as string;
            doc.addImage(imgData, 'PNG', 15, y, 25, 25);
        } catch (e) {
            console.error("Could not load company logo for PDF");
        }
    }

    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text(companyProfile.name, 45, y + 10);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text('Transaction Receipt', 45, y + 18);

    doc.setFontSize(10);
    doc.text(formatDate(transaction.date), page_width - 15, y + 10, { align: 'right' });
    doc.text(`ID: ${transaction.id}`, page_width - 15, y + 15, { align: 'right' });
    
    y += 35;

    // --- Customer & Transaction Info ---
    doc.setLineWidth(0.2);
    doc.line(15, y, page_width - 15, y);
    y += 7;
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Customer Details', 15, y);
    doc.text('Transaction Info', page_center, y);
    y += 6;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${toTitleCase(customer.name)}`, 15, y);
    doc.text(`District: ${transaction.district}`, page_center, y);
    let customerDetailsY = y + 5;
    if(customer.address) {
        const addressLines = doc.splitTextToSize(customer.address, (page_center - 20));
        doc.text(addressLines, 15, customerDetailsY);
        customerDetailsY += (addressLines.length * 4);
    }
    doc.text(`TIN: ${customer.tin || 'N/A'}`, 15, customerDetailsY);
    customerDetailsY += 5;
    doc.text(`${customer.idType}: ${customer.idNumber}`, 15, customerDetailsY);
    
    let transactionInfoY = y + 5;
    doc.text(`SD Number: ${transaction.sdNumber}`, page_center, transactionInfoY);
    transactionInfoY += 5;
    if(transaction.location) {
        doc.text(`Location: ${transaction.location}`, page_center, transactionInfoY);
    }
    
    y = Math.max(customerDetailsY, transactionInfoY) + 10;
    
    // --- Purchase Summary ---
    doc.line(15, y, page_width - 15, y);
    y += 7;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Purchase Summary', 15, y);
    y += 5;

    const summaryBody = [];
    if (transaction.wetWeight) summaryBody.push(['Wet Weight', transaction.wetWeight.toFixed(2)]);
    if (transaction.dryWeight) summaryBody.push(['Dry Weight', transaction.dryWeight.toFixed(2)]);
    if (transaction.beforeSmelt) summaryBody.push(['Before Smelt', transaction.beforeSmelt.toFixed(2)]);
    summaryBody.push(['Amount (DWT)', transaction.amountDwt.toFixed(2)]);
    summaryBody.push(['Gross DWT', formatCurrency(transaction.grossDwt)]);
    if (transaction.purity) summaryBody.push(['Purity', `${transaction.purity}%`]);
    summaryBody.push(['Total', formatCurrency(transaction.total)]);

    autoTable(doc, {
        startY: y,
        body: summaryBody,
        theme: 'grid',
        styles: { fontSize: 10, cellPadding: 1.5, lineWidth: 0.1 },
        columnStyles: { 1: { halign: 'right' } },
        head: [],
        didParseCell: (data) => {
            if (Array.isArray(data.row.raw) && data.row.raw[0] === 'Total') {
                data.cell.styles.fillColor = '#000000';
                data.cell.styles.textColor = '#FBBF24';
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fontSize = 11;
            }
        },
    });

    y = (doc as any).lastAutoTable.finalY + 10;
    
    // --- Tax Calculation ---
    doc.line(15, y, page_width - 15, y);
    y += 7;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Tax Calculation', 15, y);
    y += 6;
    
    const taxItems = [
        { label: 'ER$', value: formatCurrency(transaction.er) },
        { label: 'US Rate', value: formatCurrency(transaction.usRate) },
        { label: 'G$', value: formatCurrency(transaction.g) },
        { label: 'R$ (5%)', value: formatCurrency(transaction.r) },
        { label: 'T$ (2.5%)', value: formatCurrency(transaction.t) },
    ];
    
    const taxColWidth = (page_width - 30) / 5;
    let taxStartX = 15;

    doc.setFontSize(9);
    taxItems.forEach((item) => {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100);
        doc.text(item.label, taxStartX, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0);
        doc.text(item.value, taxStartX, y + 5);
        taxStartX += taxColWidth;
    });

    y += 20;

    // --- Signatures ---
    doc.line(30, y, 90, y);
    doc.text('Managing Director', 45, y + 5);

    doc.line(page_width - 90, y, page_width - 30, y);
    doc.text('Received by', page_center + 35, y + 5);

    y = page_width > 200 ? 260 : 250; 

    // --- Footer ---
    doc.line(15, y, page_width - 15, y);
    y += 5;
    doc.setFontSize(8);
    doc.text(companyProfile.name, page_center, y, { align: 'center' });
    y += 3;
    if (companyProfile.tin) {
      doc.text(`License No.: ${companyProfile.tin}`, page_center, y, { align: 'center' });
      y+= 3;
    }
    const footerLine2 = [companyProfile.email, companyProfile.website].filter(Boolean).join(' | ');
    doc.text(footerLine2, page_center, y, { align: 'center' });
    y += 3;
    doc.text(companyProfile.phone, page_center, y, { align: 'center' });
    y += 5;
    
    // --- Color bar ---
    const bar_width = (page_width - 30) / 3;
    doc.setFillColor(220, 38, 38);
    doc.rect(15, y, bar_width, 1.5, 'F');
    doc.setFillColor(252, 211, 77);
    doc.rect(15 + bar_width, y, bar_width, 1.5, 'F');
    doc.setFillColor(22, 163, 74);
    doc.rect(15 + bar_width * 2, y, bar_width, 1.5, 'F');

    doc.save(`Receipt-${transaction.id}.pdf`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-8 w-8 p-0">
          <span className="sr-only">Open menu</span>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => router.push(`/transactions/${transaction.id}/edit`)}>
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push(`/transactions/${transaction.id}/print`)}>
          <Printer className="mr-2 h-4 w-4" />
          Print Receipt
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleDownloadPdf}>
          <Download className="mr-2 h-4 w-4" />
          Download PDF
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DeleteTransactionAction transactionId={transaction.id} customerName={transaction.customerName} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default function TransactionsPage() {
  const firestore = useFirestore();
  const [transactionSearchTerm, setTransactionSearchTerm] = useState('');
  const [isSimplifyMode, setIsSimplifyMode] = useState(false);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(
    useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore])
  );
  
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(
    useMemoFirebase(() => firestore ? query(collection(firestore, 'transactions'),) : null, [firestore])
  );
  
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const uniqueLocations = useMemo(() => {
    if (!customers) return [];
    const locations = customers
      .map(c => c.location)
      .filter((l): l is string => !!l && l.trim() !== '');
    return [...new Set(locations)];
  }, [customers]);

  useEffect(() => {
    const savedMode = localStorage.getItem('simplifyMode') === 'true';
    setIsSimplifyMode(savedMode);
  }, []);

  const handleModeChange = (checked: boolean) => {
    setIsSimplifyMode(checked);
    localStorage.setItem('simplifyMode', String(checked));
  }

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    const lowercasedFilter = transactionSearchTerm.toLowerCase();
    if (!lowercasedFilter) return transactions;
    
    return transactions.filter(transaction => {
      return (
        transaction.id.toLowerCase().includes(lowercasedFilter) ||
        transaction.customerName?.toLowerCase().includes(lowercasedFilter) ||
        transaction.date?.toLowerCase().includes(lowercasedFilter) ||
        transaction.district?.toLowerCase().includes(lowercasedFilter) ||
        transaction.sdNumber?.toLowerCase().includes(lowercasedFilter) ||
        transaction.total?.toString().toLowerCase().includes(lowercasedFilter)
      );
    });
  }, [transactions, transactionSearchTerm]);

  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'No date';
    try {
        let date: Date;
        if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
            date = parse(dateStr, 'dd.MM.yyyy', new Date());
        } else {
            date = new Date(dateStr);
        }
        if (!isValid(date)) {
            return dateStr;
        }
        return format(date, 'd MMMM yyyy, h:mm a');
    } catch {
      return dateStr;
    }
  };
  
  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div>
              <CardTitle>Point of Sale</CardTitle>
              <CardDescription>
                Create a new transaction for a walk-in customer.
              </CardDescription>
            </div>
            <div className="flex items-center space-x-2">
              <Switch id="simplify-mode" checked={isSimplifyMode} onCheckedChange={handleModeChange} />
              <Label htmlFor="simplify-mode">Simplify Mode</Label>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isSimplifyMode ? (
            <SimplifiedTransactionForm companyProfile={companyProfile} customers={customers || []} areCustomersLoading={areCustomersLoading} locations={uniqueLocations} />
          ) : (
            <AdvancedTransactionForm companyProfile={companyProfile} customers={customers || []} areCustomersLoading={areCustomersLoading} locations={uniqueLocations} />
          )}
        </CardContent>
      </Card>
  
      <Collapsible>
        <CollapsibleTrigger asChild>
           <Button variant="outline" className="w-full">
            <ChevronsUpDown className="mr-2 h-4 w-4"/>
            View All Transactions
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-4">
              <Card>
                  <CardHeader>
                    <CardTitle>All Transactions</CardTitle>
                    <CardDescription>A complete list of all transactions recorded in the system.</CardDescription>
                     <div className="pt-4">
                        <Input
                            placeholder="Filter by receipt #, customer, date, etc..."
                            value={transactionSearchTerm}
                            onChange={(e) => setTransactionSearchTerm(e.target.value)}
                            className="max-w-sm"
                        />
                    </div>
                  </CardHeader>
                  <CardContent>
                      {areTransactionsLoading ? (
                          <div className="flex items-center justify-center p-8">
                              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                          </div>
                      ) : (
                        <>
                          {filteredTransactions.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                              {filteredTransactions.map(transaction => (
                                <Card key={transaction.id} className="flex flex-col">
                                  <CardHeader>
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <CardTitle className="text-lg">
                                                <Link href={`/customers/${transaction.customerId}`} className="hover:underline">
                                                    {toTitleCase(transaction.customerName)}
                                                </Link>
                                            </CardTitle>
                                            <CardDescription>{formatDate(transaction.date)}</CardDescription>
                                            <p className="text-xs text-accent-foreground font-mono pt-1">ID: {transaction.id}</p>
                                        </div>
                                        <TransactionActions transaction={transaction} customers={customers} companyProfile={companyProfile} />
                                    </div>
                                  </CardHeader>
                                  <CardContent className="space-y-3 flex-grow">
                                    <Separator />
                                     <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">Total</span>
                                        <span className="font-bold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(transaction.total)}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">District</span>
                                        <span className="font-medium">{transaction.district}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">SD Number</span>
                                        <span className="font-medium">{transaction.sdNumber}</span>
                                    </div>
                                  </CardContent>
                                  <CardFooter>
                                     <Button variant="outline" size="sm" className="w-full" asChild>
                                        <Link href={`/transactions/${transaction.id}/print`} target="_blank">
                                            <Printer className="mr-2 h-4 w-4" />
                                            Print Receipt
                                        </Link>
                                     </Button>
                                  </CardFooter>
                                </Card>
                              ))}
                            </div>
                          ) : (
                            <div className="text-center py-16 border-2 border-dashed rounded-lg">
                                <h3 className="text-xl font-semibold">No Transactions Found</h3>
                                <p className="text-muted-foreground mt-2">Try adjusting your search or add a new transaction.</p>
                            </div>
                          )}
                        </>
                      )}
                  </CardContent>
              </Card>
          </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
