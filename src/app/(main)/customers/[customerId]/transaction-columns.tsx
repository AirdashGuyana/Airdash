'use client';

import { ColumnDef } from '@tanstack/react-table';
import { Transaction, Customer, CompanyProfile } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, MoreHorizontal, Image as ImageIcon, Printer, Download } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import Image from 'next/image';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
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
} from "@/components/ui/alert-dialog"
import { useFirestore, useUser } from '@/firebase';
import { doc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { logActivity } from '@/lib/activity-log';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const toTitleCase = (str: string) => str ? str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()) : '';
const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

const DeleteTransactionMenuItem = ({ transaction }: { transaction: Transaction }) => {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { user } = useUser();

  const handleDelete = () => {
    if (!firestore) {
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Firestore is not available.',
        });
        return;
    }
    const transactionDocRef = doc(firestore, 'transactions', transaction.id);
    deleteDocumentNonBlocking(transactionDocRef);

    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Transaction',
      entityId: transaction.id,
      details: `Deleted transaction for ${transaction.customerName}`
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

export const getTransactionColumns = (customer: Customer, companyProfile: CompanyProfile | null): ColumnDef<Transaction>[] => ([
  {
    accessorKey: 'date',
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Date
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
        const dateStr = row.getValue('date') as string;
        if (!dateStr) return null;
        try {
            let date: Date;
            if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }

            if(isNaN(date.getTime())) {
                 return <span>{dateStr}</span>;
            }
            return <span>{format(date, 'd MMMM yyyy, h:mm a')}</span>;
        } catch {
            return <span>{dateStr}</span>;
        }
    }
  },
  {
    accessorKey: 'total',
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className='justify-end w-full'
        >
          Total
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue('total'));
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(amount);

      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
   {
    accessorKey: 'amountDwt',
    header: 'Amount (DWT)',
    cell: ({ row }) => <div className="text-right">{row.getValue('amountDwt')}</div>,
  },
  {
    accessorKey: 'grossDwt',
    header: 'Gross DWT',
     cell: ({ row }) => {
      const amount = parseFloat(row.getValue('grossDwt'));
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(amount);

      return <div className="text-right">{formatted}</div>;
    },
  },
  {
    accessorKey: 'district',
    header: 'District',
  },
  {
    accessorKey: 'receiptUrl',
    header: 'Receipt',
    cell: ({ row }) => {
      const receiptUrl = row.getValue('receiptUrl') as string | undefined;

      if (!receiptUrl) {
        return <span className="text-muted-foreground text-center block w-full">N/A</span>;
      }

      return (
        <div className="flex justify-center">
            <Dialog>
                <DialogTrigger asChild>
                    <Button variant="ghost" size="icon">
                        <ImageIcon className="h-4 w-4" />
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Receipt</DialogTitle>
                    </DialogHeader>
                    <div className="relative w-full aspect-[16/9] overflow-hidden rounded-md">
                    <Image src={receiptUrl} alt="Transaction Receipt" layout="fill" objectFit="contain" />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
      );
    },
  },
    {
    id: 'actions',
    cell: ({ row, table }) => {
      const transaction = row.original;
      const { customer, companyProfile } = table.options.meta as { customer: Customer; companyProfile: CompanyProfile | null };
      const router = useRouter();
      const { toast } = useToast();

      const handleDownloadPdf = async () => {
        if (!customer || !companyProfile) {
            toast({ variant: "destructive", title: "Error", description: "Data not ready for PDF generation." });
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
                return isValid(date) ? format(date, 'd MMMM yyyy, h:mm a') : dateStr;
            } catch { return dateStr; }
        };
        const netDwt = transaction.amountDwt > 0 ? transaction.total / transaction.amountDwt : 0;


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
            const fullAddress = `${customer.address}, Guyana`;
            const addressLines = doc.splitTextToSize(fullAddress, (page_center - 20));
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
        summaryBody.push(['Net DWT', formatCurrency(netDwt)]);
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
        <div className="flex justify-end">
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
                <DeleteTransactionMenuItem transaction={transaction} />
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
]);