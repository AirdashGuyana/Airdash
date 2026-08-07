'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer } from '@/lib/types';
import { Loader2, Wand2, MoreHorizontal, Eye, Edit, Copy, GitMerge, Trash2, AlertTriangle, Phone, MapPin } from 'lucide-react';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/button';
import { useState, useMemo, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-log';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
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
import { MergeCustomerDialog } from '@/components/customers/merge-customer-dialog';
import { Tooltip, TooltipProvider, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { toTitleCase } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';

const getInitials = (name: string) => {
  const parts = name.split(' ').filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const parseAddress = (address: string = '') => {
  if (!address) return { lot: '', street: '', town: '', region: '' };
  const parts = address.split(',').map((s) => s.trim());
  return {
    lot: '',
    street: parts[0] || '',
    town: parts[1] || '',
    region: parts[2] || '',
  };
};

const getStructuredAddress = (customer: Customer) => {
  if (customer.addressStructured) {
    return {
      lot: customer.addressStructured.lot || '',
      street: customer.addressStructured.street || '',
      town: customer.addressStructured.town || '',
      region: customer.addressStructured.region || ''
    };
  }
  return parseAddress(customer.address);
};

const AddCustomerDialog = dynamic(
  () => import('@/components/customers/add-customer-dialog').then(mod => mod.AddCustomerDialog),
  { 
    ssr: false,
    loading: () => <div className="h-10 w-32 rounded-md bg-muted animate-pulse" />
  }
);

const DeleteCustomerMenuItem = ({ customerId, customerName }: { customerId: string, customerName: string }) => {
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
    const customerDocRef = doc(firestore, 'customers', customerId);
    deleteDocumentNonBlocking(customerDocRef);
    
    logActivity({
      firestore,
      user,
      action: 'delete',
      entityType: 'Customer',
      entityId: customerId,
      details: `Deleted customer: ${customerName}`
    });

    toast({
        title: 'Customer Deleted',
        description: `Successfully deleted ${customerName}.`,
    });
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <div className="relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 text-destructive">
           <Trash2 className="mr-2 h-4 w-4" />
          Delete customer
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the customer
            &quot;{customerName}&quot; and remove their data from our servers.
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

const CustomerActions = ({ customer }: { customer: Customer & { duplicateReason?: string } }) => {
    const router = useRouter();
    const [isMergeDialogOpen, setIsMergeDialogOpen] = useState(false);

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-8 w-8 p-0">
                        <span className="sr-only">Open menu</span>
                        <MoreHorizontal className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => router.push(`/customers/${customer.id}`)}>
                        <Eye className="mr-2 h-4 w-4" />View details
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push(`/customers/${customer.id}/edit`)}>
                        <Edit className="mr-2 h-4 w-4" />Edit customer
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigator.clipboard.writeText(customer.id)}>
                        <Copy className="mr-2 h-4 w-4" />Copy customer ID
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setIsMergeDialogOpen(true)}>
                        <GitMerge className="mr-2 h-4 w-4" />Merge Customer
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DeleteCustomerMenuItem customerId={customer.id} customerName={customer.name} />
                </DropdownMenuContent>
            </DropdownMenu>
            <MergeCustomerDialog 
              isOpen={isMergeDialogOpen}
              onOpenChange={setIsMergeDialogOpen}
              primaryCustomer={customer}
            />
        </>
    );
};

export default function CustomersPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [idStatusFilter, setIdStatusFilter] = useState('all');

  const customersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'customers');
  }, [firestore]);

  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(customersQuery);

  const isLoading = isUserLoading || areCustomersLoading;

  // Scroll restoration logic
  useEffect(() => {
    if (!isLoading) {
      const savedScrollPos = sessionStorage.getItem('customers-scroll-position');
      if (savedScrollPos) {
        const timer = setTimeout(() => {
          window.scrollTo({
            top: parseInt(savedScrollPos, 10),
            behavior: 'instant'
          });
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [isLoading]);

  useEffect(() => {
    const handleScroll = () => {
      if (!isLoading) {
        sessionStorage.setItem('customers-scroll-position', window.scrollY.toString());
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isLoading]);

  const customersWithDuplicateInfo = useMemo(() => {
    if (!customers) return [];

    const nameMap = new Map<string, string[]>();
    const idNumberMap = new Map<string, string[]>();

    customers.forEach(customer => {
        const normalizedName = customer.name.toLowerCase().trim();
        if (!nameMap.has(normalizedName)) nameMap.set(normalizedName, []);
        nameMap.get(normalizedName)!.push(customer.id);
        if (customer.idNumber) {
            const idNumber = customer.idNumber.trim();
            if (idNumber) {
              if (!idNumberMap.has(idNumber)) idNumberMap.set(idNumber, []);
              idNumberMap.get(idNumber)!.push(customer.id);
            }
        }
    });
    
    const duplicateIds = new Map<string, string>();
    nameMap.forEach((ids) => { if (ids.length > 1) ids.forEach(id => duplicateIds.set(id, 'Similar Name')); });
    idNumberMap.forEach((ids) => { if (ids.length > 1) ids.forEach(id => duplicateIds.set(id, 'Same ID Number')); });

    return customers.map(c => ({ ...c, duplicateReason: duplicateIds.get(c.id) }));
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    let results = customersWithDuplicateInfo;

    // Apply ID status filter
    if (idStatusFilter === 'has_id') {
      results = results.filter(c => c.idImageUrlFront && c.idImageUrlBack);
    } else if (idStatusFilter === 'missing_id') {
      results = results.filter(c => !c.idImageUrlFront || !c.idImageUrlBack);
    }

    // Apply search term filter
    const lowercasedFilter = searchTerm.toLowerCase();
    if (!lowercasedFilter) return results;
    
    return results.filter(customer => {
        return (
          customer.name?.toLowerCase().includes(lowercasedFilter) ||
          customer.accountNumber?.toLowerCase().includes(lowercasedFilter) ||
          customer.idNumber?.toLowerCase().includes(lowercasedFilter) ||
          customer.tin?.toLowerCase().includes(lowercasedFilter) ||
          customer.address?.toLowerCase().includes(lowercasedFilter) ||
          (customer.sdNumbers && customer.sdNumbers.some((sd: string) => sd.toLowerCase().includes(lowercasedFilter)))
        );
      });
  }, [customersWithDuplicateInfo, searchTerm, idStatusFilter]);

  const customersMissingAccountNumber = useMemo(() => {
    return customers?.filter(c => !c.accountNumber).length || 0;
  }, [customers]);
  
  const generateAccountNumber = (fullName: string) => {
    const names = fullName.split(' ').filter(Boolean);
    const firstInitial = names.length > 0 ? names[0].charAt(0).toUpperCase() : '';
    const lastInitial = names.length > 1 ? names[names.length - 1].charAt(0).toUpperCase() : (names.length === 1 ? names[0].charAt(1).toUpperCase() : '');
    const uniqueId = Math.random().toString().slice(2, 8);
    return `${firstInitial}${lastInitial}-${uniqueId}`;
  };

  const handleBackfill = async () => {
    if (!firestore || !customers) return;
    
    const customersToUpdate = customers.filter(c => !c.accountNumber);
    if (customersToUpdate.length === 0) {
      toast({ title: 'No Action Needed', description: 'All customers already have an account number.' });
      return;
    }
    
    setIsBackfilling(true);
    const batch = writeBatch(firestore);

    customersToUpdate.forEach(customer => {
      const customerRef = doc(firestore, 'customers', customer.id);
      const newAccountNumber = generateAccountNumber(customer.name);
      batch.update(customerRef, { accountNumber: newAccountNumber });
    });

    try {
      await batch.commit();
      
      logActivity({
        firestore,
        user,
        action: 'update',
        entityType: 'Customer',
        entityId: 'batch',
        details: `Generated account numbers for ${customersToUpdate.length} customers.`
      });
      
      toast({ title: 'Success', description: `Generated account numbers for ${customersToUpdate.length} customers.` });
    } catch (error) {
      console.error("Error backfilling account numbers:", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not generate account numbers.' });
    } finally {
      setIsBackfilling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-4">
        <div className="w-full md:w-auto flex flex-col-reverse sm:flex-row gap-2">
         {customersMissingAccountNumber > 0 && (
            <Button variant="outline" onClick={handleBackfill} disabled={isBackfilling || isLoading}>
              {isBackfilling ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="mr-2 h-4 w-4" />
              )}
              Generate Missing Account #s ({customersMissingAccountNumber})
            </Button>
          )}
         <AddCustomerDialog />
        </div>
      </div>

      <Card>
        <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4">
                <Input
                    placeholder="Search by name, ID, TIN, SD#, etc..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="max-w-sm"
                />
                 <Select value={idStatusFilter} onValueChange={setIdStatusFilter}>
                    <SelectTrigger className="w-full sm:w-[180px]">
                        <SelectValue placeholder="Filter by ID status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Customers</SelectItem>
                        <SelectItem value="has_id">ID on File</SelectItem>
                        <SelectItem value="missing_id">Missing ID</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
             <>
                {filteredCustomers.length > 0 ? (
                    <div className="space-y-3">
                        {filteredCustomers.map(customer => {
                            const addr = getStructuredAddress(customer);
                            return (
                            <Card key={customer.id} className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 border-emerald-800/10 bg-card/50 backdrop-blur-sm shadow-sm hover:shadow-md transition-all duration-300">
                                <div className="flex items-center gap-4 flex-1 min-w-0">
                                    {/* ID Profile Picture or Initials */}
                                    <div className="h-12 w-12 rounded-full overflow-hidden border border-emerald-500/20 bg-emerald-500/5 shrink-0 flex items-center justify-center relative">
                                        {customer.idImageUrlFront ? (
                                            <img 
                                                src={customer.idImageUrlFront} 
                                                alt={customer.name} 
                                                className="h-full w-full object-cover" 
                                            />
                                        ) : (
                                            <span className="text-emerald-400 font-extrabold text-sm">
                                                {getInitials(customer.name)}
                                            </span>
                                        )}
                                    </div>

                                    {/* Responsive Info Grid */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 flex-1 min-w-0">
                                        {/* Column 1: Name and Account */}
                                        <div className="min-w-0">
                                            <CardTitle className="text-base font-extrabold tracking-tight text-foreground leading-tight">
                                                {customer.duplicateReason && (
                                                    <span className="inline-block mr-1.5 align-middle">
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>Potential Duplicate: {customer.duplicateReason}</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    </span>
                                                )}
                                                <Link href={`/customers/${customer.id}`} className="hover:underline hover:text-emerald-400 transition-colors align-middle break-words whitespace-normal inline">
                                                    {toTitleCase(customer.name)}
                                                </Link>
                                                {customer.signatureDataUrl && (
                                                    <span className="inline-block ml-1.5 align-middle">
                                                        <TooltipProvider>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <Badge variant="outline" className="h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[9px] px-1.5 py-0 cursor-help select-none">
                                                                        Signed
                                                                    </Badge>
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    <p>Digital Signature is on file</p>
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    </span>
                                                )}
                                            </CardTitle>
                                            <CardDescription className="text-xs font-mono mt-1">{customer.accountNumber || 'No Account #'}</CardDescription>
                                        </div>

                                        {/* Column 2: Contact & TIN */}
                                        <div className="text-xs space-y-1">
                                            <div className="flex items-center gap-1.5 text-foreground font-medium">
                                                <Phone className="h-3.5 w-3.5 text-emerald-500/60 shrink-0" />
                                                <span>{customer.phoneNumber || 'N/A'}</span>
                                            </div>
                                            <div className="text-muted-foreground">
                                                <span className="font-semibold text-[9px] uppercase text-muted-foreground/60 mr-1.5">TIN</span>
                                                <span className="text-foreground">{customer.tin || 'N/A'}</span>
                                            </div>
                                        </div>

                                        {/* Column 3: ID Document & Licenses */}
                                        <div className="text-xs space-y-1">
                                            <div className="text-foreground">
                                                <span className="font-semibold text-[9px] uppercase text-muted-foreground/60 mr-1.5">{customer.idType || 'ID'}</span>
                                                <span>{customer.idNumber || 'N/A'}</span>
                                            </div>
                                            <div className="flex flex-wrap gap-1 items-center">
                                                <span className="font-semibold text-[9px] uppercase text-muted-foreground/60 mr-1">SD#</span>
                                                {customer.sdNumbers && customer.sdNumbers.length > 0 ? (
                                                    customer.sdNumbers.map(sd => (
                                                        <Badge key={sd} variant="secondary" className="text-[9px] py-0 px-1 font-mono leading-none h-4">
                                                            {sd}
                                                        </Badge>
                                                    ))
                                                ) : (
                                                    <span className="text-muted-foreground text-[10px]">None</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Column 4: Address */}
                                        <div className="text-xs flex items-start gap-1.5 text-muted-foreground">
                                            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-500/70" />
                                            <div className="min-w-0 leading-normal">
                                                <span className="text-foreground break-words">{customer.address ? `${customer.address}, Guyana` : 'N/A'}</span>
                                                {customer.address && !customer.addressStructured && (
                                                    <Badge variant="outline" className="h-4 bg-amber-500/10 text-amber-600 border-amber-500/20 text-[9px] px-1 py-0 ml-1 inline-flex align-middle">
                                                        Old Format
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex justify-end shrink-0 pl-2">
                                    <CustomerActions customer={customer} />
                                </div>
                            </Card>
                        )})}
                    </div>
                ) : (
                    <div className="text-center py-16 border-2 border-dashed rounded-lg">
                        <h3 className="text-xl font-semibold">No Customers Found</h3>
                        <p className="text-muted-foreground mt-2">Try adjusting your search or add a new customer.</p>
                    </div>
                )}
             </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
