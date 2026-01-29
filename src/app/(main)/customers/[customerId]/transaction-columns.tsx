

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

const toTitleCase = (str: string) => str ? str.replace(/\\w\\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()) : '';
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
        try {
            let date: Date;
            if (dateStr.includes('.')) {
                date = parse(dateStr, 'dd.MM.yyyy', new Date());
            } else {
                date = new Date(dateStr);
            }
            if(isNaN(date.getTime())) {
                 return <span>{dateStr}</span>;
            }
            return <span>{format(date, 'd MMMM yyyy')}</span>;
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
    accessorKey: 'priceDwt',
    header: 'Price (DWT)',
     cell: ({ row }) => {
      const amount = parseFloat(row.getValue('priceDwt'));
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

      const handleDownloadPdf = () => {
        if (!companyProfile) {
            toast({ variant: "destructive", title: "Error", description: "Company profile not loaded." });
            return;
        }

        const doc = new jsPDF();
        const formatDate = (dateStr: string) => {
            if (!dateStr) return 'N/A';
            try {
                let date: Date;
                if (dateStr.includes('.')) { date = parse(dateStr, 'dd.MM.yyyy', new Date()); } 
                else { date = new Date(dateStr); }
                return isValid(date) ? format(date, 'd MMMM yyyy') : dateStr;
            } catch { return dateStr; }
        };
        
        doc.setFontSize(20);
        doc.text(companyProfile.name, 105, 20, { align: 'center' });
        doc.setFontSize(12);
        doc.text('Transaction Receipt', 105, 28, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Date: ${formatDate(transaction.date)}`, 14, 40);
        doc.text(`Transaction ID: ${transaction.id}`, 14, 45, { charSpace: -0.5, maxWidth: 180 });

        doc.text(`Customer: ${toTitleCase(customer.name)}`, 14, 55);
        doc.text(`ID: ${customer.idNumber} (${customer.idType})`, 14, 60);
        if(customer.tin) doc.text(`TIN: ${customer.tin}`, 14, 65);

        autoTable(doc, {
          startY: 75,
          head: [['Description', 'Value']],
          body: [
            ['Amount (DWT)', transaction.amountDwt.toFixed(2)],
            ['Price (DWT)', formatCurrency(transaction.priceDwt)],
            ...(transaction.purity ? [['Purity', `${transaction.purity}%`]] : []),
            ['Total', { content: formatCurrency(transaction.total), styles: { fontStyle: 'bold' } }],
          ],
          theme: 'striped',
          headStyles: { fillColor: [40, 40, 40] }
        });

        const finalY = (doc as any).lastAutoTable.finalY;

        doc.text('Tax Calculation', 14, finalY + 10);
        autoTable(doc, {
            startY: finalY + 15,
            body: [
                ['ER$', formatCurrency(transaction.er)],
                ['US Rate', formatCurrency(transaction.usRate)],
                ['G$', formatCurrency(transaction.g)],
                ['R$', formatCurrency(transaction.r)],
                ['T$', formatCurrency(transaction.t)],
            ],
            theme: 'plain',
            columnStyles: { 0: { fontStyle: 'bold' } },
        });
        
        const finalFinalY = (doc as any).lastAutoTable.finalY;
        
        doc.setFontSize(8);
        doc.text('Signatures', 14, finalFinalY + 20);
        doc.line(14, finalFinalY + 25, 74, finalFinalY + 25);
        doc.text('Managing Director', 32, finalFinalY + 30);
        doc.line(136, finalFinalY + 25, 196, finalFinalY + 25);
        doc.text('Received by', 158, finalFinalY + 30);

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
