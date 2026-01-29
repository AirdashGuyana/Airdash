

'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, PlusCircle, Printer, Upload, Camera, MoreHorizontal, Trash2, Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, serverTimestamp, addDoc, updateDoc, doc, arrayUnion, setDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser, useDoc } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { logActivity } from '@/lib/activity-log';
import Link from 'next/link';
import { IdCaptureDialog } from '@/components/customers/id-capture-dialog';
import { CalculatorDialog } from '@/components/calculator-dialog';
import Image from 'next/image';
import { format, parse, isValid } from 'date-fns';
import { useRouter } from 'next/navigation';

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

const transactionFormSchema = z.object({
  customerName: z.string().min(1, { message: 'Customer name is required.' }),
  date: z.string().min(1, { message: 'A date is required.'}),
  district: z.string().min(1, { message: 'District is required.' }),
  amountDwt: z.coerce.number().min(0, { message: 'Amount must be a positive number.' }),
  priceDwt: z.coerce.number().min(0, { message: 'Price must be a positive number.' }),
  purity: z.coerce.number().min(0).optional(),
  total: z.coerce.number(),
  er: z.coerce.number().min(0, { message: 'ER$ must be a positive number.' }),
  usRate: z.coerce.number().min(0, { message: 'US Rate must be a positive number.' }),
  g: z.coerce.number().min(0, { message: 'G$ must be a positive number.' }),
  r: z.coerce.number().min(0, { message: 'R$ must be a positive number.' }),
  t: z.coerce.number().min(0, { message: 'T$ must be a positive number.' }),
  receiptUrl: z.string().optional(),
  sdNumber: z.string().min(1, { message: 'An SD number is required.' }),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  idType: z.enum(['ID', 'PASSPORT', 'DRIVERS']).optional(),
  idNumber: z.string().optional(),
  tin: z.string().optional(),
  idImageUrlFront: z.string().optional(),
  idImageUrlBack: z.string().optional(),
  beforeSmelt: z.coerce.number().optional(),
  dryWeight: z.coerce.number().optional(),
  wetWeight: z.coerce.number().optional(),
});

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
    if (!firestore) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Firestore is not available.',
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
            if (dateStr.includes('.')) { date = parse(dateStr, 'dd.MM.yyyy', new Date()); } 
            else { date = new Date(dateStr); }
            return isValid(date) ? format(date, 'd MMMM yyyy') : dateStr;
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
    summaryBody.push(['Price (DWT)', formatCurrency(transaction.priceDwt)]);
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
            if (data.row.raw?.[0] === 'Total') {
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
        { label: 'R$', value: formatCurrency(transaction.r) },
        { label: 'T$', value: formatCurrency(transaction.t) },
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
      doc.text(`TIN: ${companyProfile.tin}`, page_center, y, { align: 'center' });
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
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firestore = useFirestore();
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [newSdNumber, setNewSdNumber] = useState('');
  const [isAddingSd, setIsAddingSd] = useState(false);
  
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isUploadingId, setIsUploadingId] = useState(false);

  const [capturedReceiptImage, setCapturedReceiptImage] = useState<string | null>(null);
  const [capturedIdImageFront, setCapturedIdImageFront] = useState<string | null>(null);
  const [capturedIdImageBack, setCapturedIdImageBack] = useState<string | null>(null);
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [transactionSearchTerm, setTransactionSearchTerm] = useState('');
  
  const receiptFileInputRef = useRef<HTMLInputElement>(null);

  const customersQuery = useMemoFirebase(() => {
    if (!firestore || isUserLoading) return null;
    return collection(firestore, 'customers');
  }, [firestore, isUserLoading]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'transactions');
  }, [firestore]);

  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);
  
  const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, "company_profile", "main") : null, [firestore]);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    const lowercasedFilter = transactionSearchTerm.toLowerCase();
    if (!lowercasedFilter) return transactions;
    
    return transactions.filter(transaction => {
      return (
        transaction.customerName?.toLowerCase().includes(lowercasedFilter) ||
        transaction.date?.toLowerCase().includes(lowercasedFilter) ||
        transaction.district?.toLowerCase().includes(lowercasedFilter) ||
        transaction.sdNumber?.toLowerCase().includes(lowercasedFilter) ||
        transaction.total?.toString().toLowerCase().includes(lowercasedFilter)
      );
    });
  }, [transactions, transactionSearchTerm]);


  const form = useForm<z.infer<typeof transactionFormSchema>>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      customerName: '',
      date: format(new Date(), 'dd.MM.yyyy'),
      district: '2',
      amountDwt: 0,
      priceDwt: 0,
      purity: 0,
      total: 0,
      er: 210,
      usRate: 0,
      g: 0,
      r: 0,
      t: 0,
      phoneNumber: '',
      address: '',
      idType: 'ID',
      idNumber: '',
      tin: '',
      sdNumber: '',
      receiptUrl: '',
      idImageUrlFront: '',
      idImageUrlBack: '',
      beforeSmelt: 0,
      dryWeight: 0,
      wetWeight: 0,
    },
  });
  
  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      if (type !== 'change' || !name) return;
      
      let newTotal: number | null = null;

      // Update total if amount or price changes
      if (name === 'amountDwt' || name === 'priceDwt') {
        const amountDwt = parseFloat(String(values.amountDwt) || '0');
        const priceDwt = parseFloat(String(values.priceDwt) || '0');
        if (amountDwt > 0 && priceDwt > 0) {
          newTotal = parseFloat((amountDwt * priceDwt).toFixed(2));
          if (newTotal !== values.total) {
            form.setValue('total', newTotal, { shouldValidate: true });
          }
        }
      }

      // Determine the total to use for tax calculation
      const totalForTaxes = newTotal !== null ? newTotal : parseFloat(String(values.total) || '0');

      // Update taxes if total has changed (or was just changed)
      if (name === 'amountDwt' || name === 'priceDwt' || name === 'total') {
        if (totalForTaxes > 0) {
            const g = totalForTaxes * 1.075;
            const r = g * 0.05;
            const t = g * 0.025;

            // Use getValues to avoid stale closures and be safer
            if (Math.abs(g - (form.getValues('g') || 0)) > 0.01) form.setValue('g', parseFloat(g.toFixed(2)));
            if (Math.abs(r - (form.getValues('r') || 0)) > 0.01) form.setValue('r', parseFloat(r.toFixed(2)));
            if (Math.abs(t - (form.getValues('t') || 0)) > 0.01) form.setValue('t', parseFloat(t.toFixed(2)));
        } else {
            if (form.getValues('g') !== 0) form.setValue('g', 0);
            if (form.getValues('r') !== 0) form.setValue('r', 0);
            if (form.getValues('t') !== 0) form.setValue('t', 0);
        }
      }
      
      // Purity Calculation (independent)
      if (name === 'wetWeight' || name === 'dryWeight') {
        const wetWeight = parseFloat(String(values.wetWeight) || '0');
        const dryWeight = parseFloat(String(values.dryWeight) || '0');

        if (wetWeight > 0 && dryWeight > 0) {
            const purity = (wetWeight / dryWeight) * 2307.454 - 2088.136;
            const finalPurity = Math.max(0, parseFloat(purity.toFixed(2)));
            form.setValue('purity', finalPurity, { shouldValidate: true });
        } else {
            form.setValue('purity', 0, { shouldValidate: true });
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const handleCustomerSearch = (name: string) => {
    if (name && customers) {
      const formattedName = toTitleCase(name);
      const foundCustomer = customers.find(c => c.name.toLowerCase() === formattedName.toLowerCase());
      if (foundCustomer) {
        setIsNewCustomer(false);
        setExistingCustomer(foundCustomer);
        form.setValue('customerName', foundCustomer.name);
        form.setValue('address', foundCustomer.address);
        form.setValue('idType', foundCustomer.idType);
        form.setValue('idNumber', foundCustomer.idNumber);
        form.setValue('phoneNumber', foundCustomer.phoneNumber || '');
        form.setValue('tin', foundCustomer.tin);
        if (foundCustomer.sdNumbers && foundCustomer.sdNumbers.length > 0) {
          form.setValue('sdNumber', foundCustomer.sdNumbers[0]);
        } else {
          form.setValue('sdNumber', '');
        }
        form.setValue('idImageUrlFront', foundCustomer.idImageUrlFront || '');
        setCapturedIdImageFront(foundCustomer.idImageUrlFront || null);
        form.setValue('idImageUrlBack', foundCustomer.idImageUrlBack || '');
        setCapturedIdImageBack(foundCustomer.idImageUrlBack || null);
      } else {
        setIsNewCustomer(true);
        setExistingCustomer(null);
        form.setValue('customerName', formattedName);
        form.reset({
            ...form.getValues(),
            customerName: formattedName,
            address: '',
            phoneNumber: '',
            idType: 'ID',
            idNumber: '',
            tin: '',
            sdNumber: '',
            idImageUrlFront: '',
            idImageUrlBack: '',
        });
        setCapturedIdImageFront(null);
        setCapturedIdImageBack(null);
      }
    } else if (!name) {
      setExistingCustomer(null);
      setIsNewCustomer(false);
    }
  };
  
  const handleReceiptFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    handleReceiptUpload(file);
  };
  
  const handleReceiptUpload = async (file: File) => {
      setIsUploadingReceipt(true);
      try {
          const formData = new FormData();
          formData.append('file', file);

          const response = await fetch('/api/upload-receipt', { method: 'POST', body: formData });
          if (!response.ok) throw new Error('Failed to upload.');
          const { publicUrl } = await response.json();
          
          form.setValue('receiptUrl', publicUrl);
          setCapturedReceiptImage(publicUrl);

          toast({ title: 'Success', description: `Receipt uploaded.` });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
          setCapturedReceiptImage(null);
      } finally {
          setIsUploadingReceipt(false);
      }
  };
    
    const handleIdCaptureComplete = async (images: { front: string, back: string }) => {
        setIsUploadingId(true);
        const uploadImage = async (dataUrl: string) => {
            const blob = await(await fetch(dataUrl)).blob();
            const formData = new FormData();
            formData.append('file', blob, 'captured-id.jpg');
            const response = await fetch('/api/upload-id', { method: 'POST', body: formData });
            if (!response.ok) throw new Error('Failed to upload ID image.');
            const { publicUrl } = await response.json();
            return publicUrl;
        };

        try {
            const [frontUrl, backUrl] = await Promise.all([
                uploadImage(images.front),
                uploadImage(images.back)
            ]);
            
            form.setValue('idImageUrlFront', frontUrl);
            setCapturedIdImageFront(frontUrl);
            form.setValue('idImageUrlBack', backUrl);
            setCapturedIdImageBack(backUrl);

            if (existingCustomer && firestore) {
                const customerRef = doc(firestore, 'customers', existingCustomer.id);
                await updateDoc(customerRef, { idImageUrlFront: frontUrl, idImageUrlBack: backUrl });
                setExistingCustomer(prev => prev ? { ...prev, idImageUrlFront: frontUrl, idImageUrlBack: backUrl } : null);
            }

            toast({ title: 'Upload Complete', description: 'Both ID images have been captured and uploaded.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Upload Failed', description: (error as Error).message });
        } finally {
            setIsUploadingId(false);
        }
    };
    
    const handleAddNewSdNumber = async () => {
        if (!newSdNumber.trim() || !existingCustomer || !firestore) return;
        
        setIsAddingSd(true);
        const newSdNumberTrimmed = newSdNumber.trim();
        try {
            const customerRef = doc(firestore, 'customers', existingCustomer.id);
            await updateDoc(customerRef, {
                sdNumbers: arrayUnion(newSdNumberTrimmed)
            });
            
            setExistingCustomer(prev => {
                if (!prev) return null;
                const newSdNumbers = [...(prev.sdNumbers || []), newSdNumberTrimmed];
                return { ...prev, sdNumbers: newSdNumbers };
            });

            form.setValue('sdNumber', newSdNumberTrimmed);
            setNewSdNumber('');
            toast({ title: "SD Number Added", description: `Added ${newSdNumberTrimmed} to ${existingCustomer.name}` });
        } catch (error) {
            toast({ variant: 'destructive', title: "Error", description: "Failed to add SD number." });
        } finally {
            setIsAddingSd(false);
        }
    }
  
  const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : (names.length === 1 ? names[0].charAt(1).toUpperCase() : '');
    const uniqueId = Math.random().toString().slice(2, 8); // 6-digit random number
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };


  async function onSubmit(values: z.infer<typeof transactionFormSchema>) {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'Firestore is unavailable.' });
      return;
    }
    setIsSubmitting(true);
    
    let customerId = existingCustomer?.id;
    const formattedCustomerName = toTitleCase(values.customerName);

    try {
        if (isNewCustomer) {
            const accountNumber = generateAccountNumber(formattedCustomerName);
            const newCustomerId = doc(collection(firestore, 'customers')).id;
            const newCustomerData: Partial<Customer> & { id: string } = {
                id: newCustomerId,
                name: formattedCustomerName,
                accountNumber: accountNumber,
                address: values.address,
                phoneNumber: values.phoneNumber,
                idType: values.idType,
                idNumber: values.idNumber,
                tin: values.tin,
                sdNumbers: values.sdNumber ? [values.sdNumber] : [],
                createdAt: serverTimestamp(),
                idImageUrlFront: values.idImageUrlFront,
                idImageUrlBack: values.idImageUrlBack,
            };

            for (const key in newCustomerData) {
                if (newCustomerData[key as keyof typeof newCustomerData] === undefined) {
                    delete newCustomerData[key as keyof typeof newCustomerData];
                }
            }
            
            const customerDocRef = doc(firestore, 'customers', newCustomerId);
            await setDoc(customerDocRef, newCustomerData);
            customerId = newCustomerId;

            logActivity({
              firestore,
              user,
              action: 'create',
              entityType: 'Customer',
              entityId: customerId,
              details: `Created new customer via transaction form: ${formattedCustomerName}`
            });

            toast({
                title: 'Customer Added',
                description: `Successfully added new customer ${formattedCustomerName}.`,
            });
        } else if (existingCustomer && values.phoneNumber && values.phoneNumber !== existingCustomer.phoneNumber) {
             const customerRef = doc(firestore, 'customers', existingCustomer.id);
             await updateDoc(customerRef, { phoneNumber: values.phoneNumber });
             toast({ title: "Contact Number Updated", description: `Updated phone for ${existingCustomer.name}.` });
        }
        
        if (!customerId) {
             toast({
                variant: 'destructive',
                title: 'Error',
                description: 'Could not determine customer. Please select or create one.',
            });
            setIsSubmitting(false);
            return;
        }

        const now = new Date();
        const transactionId = `VGT-${format(now, 'yyyyMMdd-HHmmss')}`;

        const transactionData: Omit<Transaction, 'id'> & { id: string } = {
            id: transactionId,
            customerId: customerId,
            customerName: formattedCustomerName,
            address: existingCustomer?.address || values.address || '',
            idType: existingCustomer?.idType || values.idType || 'ID',
            idNumber: existingCustomer?.idNumber || values.idNumber || '',
            tin: existingCustomer?.tin || values.tin || '',
            phoneNumber: values.phoneNumber || '',
            sdNumber: values.sdNumber,
            date: values.date,
            district: values.district,
            amountDwt: values.amountDwt,
            priceDwt: values.priceDwt,
            purity: values.purity,
            total: values.total,
            er: values.er,
            usRate: values.usRate,
            g: values.g,
            r: values.r,
            t: values.t,
            createdAt: serverTimestamp(),
            receiptUrl: values.receiptUrl || '',
            isPrinted: false, // Always false on creation for the queue
            beforeSmelt: values.beforeSmelt,
            dryWeight: values.dryWeight,
            wetWeight: values.wetWeight,
        };
        
        const txRef = doc(firestore, 'transactions', transactionId);
        await setDoc(txRef, transactionData);

        // Add to print queue only if enabled
        if (companyProfile?.enablePrintQueue) {
            const queueRef = doc(firestore, 'queues', 'print_queue');
            await setDoc(queueRef, {
                transactionIds: arrayUnion(transactionId)
            }, { merge: true });
        }
        
        logActivity({
          firestore,
          user,
          action: 'create',
          entityType: 'Transaction',
          entityId: transactionId,
          details: `Created transaction for ${formattedCustomerName} totaling $${values.total}`
        });

        toast({
          title: 'Transaction Added',
          description: companyProfile?.enablePrintQueue
            ? `Transaction for ${formattedCustomerName} sent to print queue.`
            : `Transaction for ${formattedCustomerName} created successfully.`,
          action: (
             <Button asChild variant="secondary" size="sm">
                <Link href={`/transactions/${transactionId}/print`} target="_blank">
                    <Printer className="mr-2 h-4 w-4" />
                    Print Receipt
                </Link>
            </Button>
          )
        });
        form.reset();
        setCustomerNameInput('');
        setCapturedReceiptImage(null);
        setCapturedIdImageFront(null);
        setCapturedIdImageBack(null);
        setIsNewCustomer(false);
        setExistingCustomer(null);

    } catch(error) {
         toast({
            variant: 'destructive',
            title: 'Error',
            description: (error as Error).message || 'Could not create transaction.',
        });
    } finally {
        setIsSubmitting(false);
    }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'No date';
    try {
      let date: Date;
      if (dateStr.includes('.')) {
        date = parse(dateStr, 'dd.MM.yyyy', new Date());
      } else {
        date = new Date(dateStr);
      }
      if (isNaN(date.getTime())) {
        return dateStr;
      }
      return format(date, 'd MMMM yyyy');
    } catch {
      return dateStr;
    }
  };
  
  const isLoading = isUserLoading || areCustomersLoading;
  const isUploading = isUploadingReceipt || isUploadingId;
  const isButtonDisabled = isSubmitting || areCustomersLoading || (!existingCustomer && !isNewCustomer && !customerNameInput) || isUploading;
  const uniqueSdNumbers = existingCustomer?.sdNumbers ? [...new Set(existingCustomer.sdNumbers)] : [];


  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Point of Sale</CardTitle>
          <CardDescription>
            Create a new transaction for a walk-in customer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-6">
                
                {/* Customer and Date */}
                <div className="space-y-6">
                   <FormItem>
                      <FormLabel>Customer Name</FormLabel>
                      <FormControl>
                          <Input 
                            placeholder="Start typing to search or create..." 
                            list="customer-suggestions"
                            value={customerNameInput}
                            onChange={(e) => setCustomerNameInput(e.target.value)}
                            onBlur={(e) => handleCustomerSearch(e.target.value)}
                          />
                      </FormControl>
                      <datalist id="customer-suggestions">
                          {customers?.map(c => <option key={c.id} value={c.name} />)}
                      </datalist>
                      <FormMessage />
                    </FormItem>
                     <FormField
                      control={form.control}
                      name="date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Date</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. 27.12.2025" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                </div>

                {/* District and SD Number */}
                 <div className="space-y-6">
                     <FormField
                        control={form.control}
                        name="district"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>District</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. Paramaribo" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {existingCustomer ? (
                          <FormField
                              control={form.control}
                              name="sdNumber"
                              render={({ field }) => (
                                  <FormItem>
                                      <FormLabel>SD Number</FormLabel>
                                      <div className="flex items-center gap-2">
                                          <Select onValueChange={field.onChange} value={field.value}>
                                              <FormControl>
                                                  <SelectTrigger>
                                                      <SelectValue placeholder="Select an SD Number" />
                                                  </SelectTrigger>
                                              </FormControl>
                                              <SelectContent>
                                                  {uniqueSdNumbers.map(sd => (
                                                      <SelectItem key={sd} value={sd}>{sd}</SelectItem>
                                                  ))}
                                              </SelectContent>
                                          </Select>
                                          <Popover>
                                              <PopoverTrigger asChild>
                                                  <Button type="button" variant="outline" size="icon" className="shrink-0">
                                                      <PlusCircle className="h-4 w-4" />
                                                  </Button>
                                              </PopoverTrigger>
                                              <PopoverContent className="w-auto p-2">
                                                  <div className="flex gap-2">
                                                      <Input
                                                          placeholder="New SD#"
                                                          value={newSdNumber}
                                                          onChange={(e) => setNewSdNumber(e.target.value)}
                                                      />
                                                      <Button onClick={handleAddNewSdNumber} disabled={isAddingSd || !newSdNumber.trim()}>
                                                          {isAddingSd ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Add'}
                                                      </Button>
                                                  </div>
                                              </PopoverContent>
                                          </Popover>
                                      </div>
                                      <FormMessage />
                                  </FormItem>
                              )}
                              />
                      ) : (
                          !isNewCustomer && customerNameInput ? <FormItem><FormLabel>SD Number</FormLabel><Skeleton className="h-10 w-full"/></FormItem> : null
                      )}
                 </div>

              </div>

              {(existingCustomer || isNewCustomer) && (
                  <Accordion type="single" collapsible defaultValue="item-1" className="w-full">
                      <AccordionItem value="item-1">
                          <AccordionTrigger>
                              <p className="text-sm font-medium text-foreground">Customer Details</p>
                          </AccordionTrigger>
                          <AccordionContent>
                              <div className="space-y-4 pt-4">
                                  {isNewCustomer ? (
                                    <>
                                        <FormField
                                            control={form.control}
                                            name="phoneNumber"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Contact Number</FormLabel>
                                                    <FormControl><Input placeholder="e.g. 592-123-4567" {...field} /></FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="address"
                                            render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Address</FormLabel>
                                                <FormControl><Textarea placeholder="123 Main St, Anytown, USA" {...field} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                            )}
                                        />
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <FormField
                                                control={form.control}
                                                name="idType"
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>ID Type</FormLabel>
                                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                        <FormControl><SelectTrigger><SelectValue placeholder="Select ID type" /></SelectTrigger></FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="ID">ID</SelectItem>
                                                            <SelectItem value="PASSPORT">Passport</SelectItem>
                                                            <SelectItem value="DRIVERS">Driver's License</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            <FormField
                                                control={form.control}
                                                name="idNumber"
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>ID Number</FormLabel>
                                                    <FormControl><Input placeholder="Enter ID number" {...field} /></FormControl>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            <FormField
                                                control={form.control}
                                                name="tin"
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>TIN</FormLabel>
                                                    <FormControl><Input placeholder="Taxpayer ID Number" {...field} /></FormControl>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            <FormField
                                                control={form.control}
                                                name="sdNumber"
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormLabel>SD Number</FormLabel>
                                                    <FormControl><Input placeholder="Initial SD#" {...field} /></FormControl>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                    </>
                                  ) : (
                                    existingCustomer && !existingCustomer.phoneNumber && (
                                      <FormField
                                          control={form.control}
                                          name="phoneNumber"
                                          render={({ field }) => (
                                              <FormItem>
                                                  <FormLabel>Add Contact Number</FormLabel>
                                                  <FormControl><Input placeholder="e.g. 592-123-4567" {...field} /></FormControl>
                                                  <FormMessage />
                                              </FormItem>
                                          )}
                                      />
                                    )
                                  )}
                                  
                                    <div>
                                        <FormLabel>ID Images</FormLabel>
                                        <div className="grid grid-cols-2 gap-4 mt-2">
                                            <div className="space-y-2">
                                                <p className="text-xs font-medium text-muted-foreground">Front</p>
                                                <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                                                    {capturedIdImageFront ? (
                                                        <Image src={capturedIdImageFront} alt="ID front preview" fill className="rounded-md object-cover" />
                                                    ) : (
                                                        <span className="text-sm text-muted-foreground">No Image</span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <p className="text-xs font-medium text-muted-foreground">Back</p>
                                                <div className="relative aspect-[16/9] w-full rounded-lg border bg-muted flex items-center justify-center">
                                                    {capturedIdImageBack ? (
                                                        <Image src={capturedIdImageBack} alt="ID back preview" fill className="rounded-md object-cover" />
                                                    ) : (
                                                        <span className="text-sm text-muted-foreground">No Image</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <IdCaptureDialog
                                            onCaptureComplete={handleIdCaptureComplete}
                                            isUploading={isUploadingId}
                                        >
                                            <Button type="button" variant="outline" className="w-full mt-2" disabled={isUploadingId}>
                                                {isUploadingId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
                                                Capture / Update ID Images
                                            </Button>
                                        </IdCaptureDialog>
                                    </div>
                              </div>
                          </AccordionContent>
                      </AccordionItem>
                  </Accordion>
              )}
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                   <FormField
                    control={form.control}
                    name="amountDwt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Amount DWT</FormLabel>
                         <div className="flex gap-2">
                            <FormControl>
                              <Input type="number" placeholder="0.00" {...field} />
                            </FormControl>
                            <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('amountDwt', val)} />
                         </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                   <FormField
                    control={form.control}
                    name="priceDwt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Price DWT</FormLabel>
                         <div className="flex gap-2">
                            <FormControl>
                              <Input type="number" placeholder="0.00" {...field} />
                            </FormControl>
                            <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('priceDwt', val)} />
                         </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="purity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Purity (%)</FormLabel>
                        <FormControl>
                            <Input type="number" placeholder="0.0" {...field} readOnly className="bg-muted"/>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                   <FormField
                    control={form.control}
                    name="usRate"
                    render={({ field }) => (
                        <FormItem>
                        <FormLabel>US Rate</FormLabel>
                        <div className="flex gap-2">
                            <FormControl>
                                <Input type="number" placeholder="0.00" {...field} />
                            </FormControl>
                            <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('usRate', val)} />
                         </div>
                        <FormMessage />
                        </FormItem>
                    )}
                    />
                   <FormField
                    control={form.control}
                    name="total"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Total</FormLabel>
                        <div className="flex gap-2">
                            <FormControl>
                              <Input type="number" {...field} onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                            </FormControl>
                             <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('total', val)} />
                         </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
              </div>

              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-2">
                    <AccordionTrigger>
                        <p className="text-sm font-medium text-foreground">Additional Weights (Optional)</p>
                    </AccordionTrigger>
                    <AccordionContent>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
                            <FormField
                                control={form.control}
                                name="wetWeight"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Wet Weight</FormLabel>
                                        <FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="dryWeight"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Dry Weight</FormLabel>
                                        <FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="beforeSmelt"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Before Smelt</FormLabel>
                                        <FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>
                    </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-3">
                    <AccordionTrigger>Tax Calculation</AccordionTrigger>
                    <AccordionContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 pt-4">
                            <FormField
                                control={form.control}
                                name="er"
                                render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>ER$</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input type="number" placeholder="0.00" {...field} />
                                        </FormControl>
                                        <CalculatorDialog initialValue={field.value} onConfirm={(val) => form.setValue('er', val)} />
                                    </div>
                                    <FormMessage />
                                    </FormItem>
                                )}
                                />
                                <FormField
                                control={form.control}
                                name="g"
                                render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>G$</FormLabel>
                                    <FormControl>
                                        <Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/>
                                    </FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}
                                />
                                <FormField
                                control={form.control}
                                name="r"
                                render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>R$</FormLabel>
                                    <FormControl>
                                        <Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/>
                                    </FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}
                                />
                                <FormField
                                control={form.control}
                                name="t"
                                render={({ field }) => (
                                    <FormItem>
                                    <FormLabel>T$</FormLabel>
                                    <FormControl>
                                        <Input type="number" placeholder="0.00" {...field} readOnly className="bg-muted"/>
                                    </FormControl>
                                    <FormMessage />
                                    </FormItem>
                                )}
                                />
                        </div>
                    </AccordionContent>
                </AccordionItem>
              </Accordion>
              
              <div className="space-y-2">
                  <FormLabel>Attach Receipt</FormLabel>
                  <div className="flex items-center gap-4">
                      <Input
                          type="file"
                          ref={receiptFileInputRef}
                          onChange={handleReceiptFileSelect}
                          className="hidden"
                          accept="image/png, image/jpeg"
                      />
                      <Button type="button" variant="outline" onClick={() => receiptFileInputRef.current?.click()} disabled={isUploadingReceipt}>
                          {isUploadingReceipt ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}
                          {capturedReceiptImage ? 'Change Receipt' : 'Attach Receipt'}
                      </Button>
                  
  
                  {capturedReceiptImage && (
                      <div className="flex items-center gap-2">
                      <Image src={capturedReceiptImage} alt="Receipt preview" width={80} height={45} className="rounded-md object-cover" />
                      <span className="text-sm text-muted-foreground">Receipt attached.</span>
                      </div>
                  )}
                  </div>
              </div>
  
              <div className="flex justify-end">
                  <Button type="submit" disabled={isButtonDisabled}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Add Transaction
                  </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
  
      <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="item-1">
              <AccordionTrigger className="text-lg font-medium">View All Transactions</AccordionTrigger>
              <AccordionContent className="pt-4">
                  <Card>
                      <CardHeader>
                        <CardTitle>All Transactions</CardTitle>
                        <CardDescription>A complete list of all transactions recorded in the system.</CardDescription>
                         <div className="pt-4">
                            <Input
                                placeholder="Filter by customer, date, district, etc..."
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
              </AccordionContent>
          </AccordionItem>
      </Accordion>
    </div>
  );
}
