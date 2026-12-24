'use client';

import { Fragment, useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, orderBy, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useDoc } from '@/firebase/firestore/use-doc';
import { FileText, FileSpreadsheet, Files, Loader2, Calendar, Search, Award, Scale, DollarSign, Percent, Download } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { PricingSheet } from '@/components/pricing-sheet';

export default function DeclarationsPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [isDownloadingXlsx, setIsDownloadingXlsx] = useState(false);
  const [isDownloadingBoth, setIsDownloadingBoth] = useState(false);

  // Firestore collections queries
  const customersQuery = useMemoFirebase(() => 
    firestore ? query(collection(firestore, 'customers'), orderBy('name', 'asc')) : null, 
    [firestore]
  );
  
  const companyProfileRef = useMemoFirebase(() => 
    firestore ? doc(firestore, 'company_profile', 'main') : null, 
    [firestore]
  );

  const { data: customers, isLoading: isCustomersLoading } = useCollection<Customer>(customersQuery);
  const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

  // Once a customer is selected, load their transactions
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !selectedCustomerId) return null;
    return query(
      collection(firestore, 'transactions'),
      where('customerId', '==', selectedCustomerId)
    );
  }, [firestore, selectedCustomerId]);

  const { data: rawTransactions, isLoading: isTxLoading } = useCollection<Transaction>(transactionsQuery);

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

  // Filter, group by SD number, and aggregate transactions for selected year
  const { yearTransactions, sdGroups, stats } = useMemo(() => {
    if (!rawTransactions) {
      return {
        yearTransactions: [],
        sdGroups: [] as Array<{
          sdNumber: string;
          transactions: Transaction[];
          stats: { dwt: number; gross: number; royalty: number; tax: number; net: number };
        }>,
        stats: { dwt: 0, gross: 0, royalty: 0, tax: 0, net: 0 }
      };
    }

    const filtered = rawTransactions.filter(tx => {
      const txDate = safeParseDate(tx.date);
      return txDate ? txDate.getFullYear() === selectedYear : false;
    });

    const computeTxMetrics = (tx: Transaction) => {
      const amountDwt = Number(tx.amountDwt || 0);
      let grossVal = 0;
      if (tx.g !== undefined && tx.g !== null && Number(tx.g) > 0) {
        grossVal = Number(tx.g);
      } else if (amountDwt > 0 && tx.grossDwt && Number(tx.grossDwt) > 0) {
        const gDwt = Number(tx.grossDwt);
        grossVal = gDwt > 100000 && amountDwt < 5 ? gDwt : (amountDwt * gDwt);
      } else if (tx.grossDwt && Number(tx.grossDwt) > 0) {
        grossVal = Number(tx.grossDwt);
      } else if (tx.total && Number(tx.total) > 0) {
        grossVal = Math.round((Number(tx.total) / 0.925) * 100) / 100;
      }

      const royaltyVal = Number(tx.r || 0) || (grossVal * 0.05);
      const taxVal = Number(tx.t || 0) || (grossVal * 0.025);
      const netVal = Number(tx.total || 0) || (grossVal - royaltyVal - taxVal);
      return { amountDwt, grossVal, royaltyVal, taxVal, netVal };
    };

    // Group by SD number
    const groupMap = new Map<string, Transaction[]>();
    filtered.forEach(tx => {
      const sdKey = String(tx.sdNumber || '').trim() || 'Unspecified';
      const existing = groupMap.get(sdKey);
      if (existing) existing.push(tx);
      else groupMap.set(sdKey, [tx]);
    });

    const sortedSdKeys = Array.from(groupMap.keys()).sort((a, b) => {
      if (a === 'Unspecified') return 1;
      if (b === 'Unspecified') return -1;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    });

    let dwt = 0;
    let gross = 0;
    let royalty = 0;
    let tax = 0;
    let net = 0;

    const groups = sortedSdKeys.map(sdKey => {
      const groupTxs = [...(groupMap.get(sdKey) || [])].sort((a, b) => {
        const dateA = safeParseDate(a.date)?.getTime() || 0;
        const dateB = safeParseDate(b.date)?.getTime() || 0;
        return dateB - dateA;
      });

      const groupStats = { dwt: 0, gross: 0, royalty: 0, tax: 0, net: 0 };
      groupTxs.forEach(tx => {
        const m = computeTxMetrics(tx);
        groupStats.dwt += m.amountDwt;
        groupStats.gross += m.grossVal;
        groupStats.royalty += m.royaltyVal;
        groupStats.tax += m.taxVal;
        groupStats.net += m.netVal;
      });

      dwt += groupStats.dwt;
      gross += groupStats.gross;
      royalty += groupStats.royalty;
      tax += groupStats.tax;
      net += groupStats.net;

      return {
        sdNumber: sdKey,
        transactions: groupTxs,
        stats: groupStats,
      };
    });

    const sortedAll = groups.flatMap(g => g.transactions);

    return {
      yearTransactions: sortedAll,
      sdGroups: groups,
      stats: { dwt, gross, royalty, tax, net }
    };
  }, [rawTransactions, selectedYear]);

  // Selected customer details
  const selectedCustomer = useMemo(() => {
    return customers?.find(c => c.id === selectedCustomerId) || null;
  }, [customers, selectedCustomerId]);

  // Filtered customer list for autocomplete dropdown
  const filteredCustomers = useMemo(() => {
    if (!customers) return [];
    if (!searchQuery.trim()) return customers;
    return customers.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      c.tin?.includes(searchQuery)
    );
  }, [customers, searchQuery]);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => current - i);
  }, []);

  const formatCurrency = (amount: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

  // Helper to fetch a single document file from API
  const fetchAndTriggerDownload = async (formatType: 'docx' | 'xlsx') => {
    if (!selectedCustomer) throw new Error('No customer selected');

    const response = await fetch('/api/declaration', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer: {
          name: selectedCustomer.name,
          tin: selectedCustomer.tin || 'N/A',
          idType: selectedCustomer.idType || 'ID',
          idNumber: selectedCustomer.idNumber || 'N/A',
          address: selectedCustomer.address || 'N/A',
        },
        company: {
          name: companyProfile?.name || 'Venita Gold Trading',
          address: companyProfile?.address || '111 Miles Mahdia, Potaro-Siparuni, Guyana',
          tin: companyProfile?.tin || '1155846921',
          email: companyProfile?.email || 'Office@venitagoldtrading.com',
          phone: companyProfile?.phone || '592-601-5609',
          signatory: (companyProfile as any)?.signatory || 'Venita Singh',
        },
        year: selectedYear,
        transactions: yearTransactions,
        format: formatType,
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      const errMessage = errData?.details || errData?.error || 'Failed to generate file';
      throw new Error(errMessage);
    }

    const contentDisposition = response.headers.get('Content-Disposition');
    let filename = formatType === 'docx' 
      ? `Declaration_${selectedCustomer.name.replace(/[^a-zA-Z0-9]/g, '_')}_${selectedYear}.docx`
      : `Statement_${selectedCustomer.name.replace(/[^a-zA-Z0-9]/g, '_')}_${selectedYear}.xlsx`;

    if (contentDisposition) {
      const matches = /filename="([^"]+)"/.exec(contentDisposition);
      if (matches && matches[1]) {
        filename = matches[1];
      }
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  // Trigger download api bridge & log billing event
  const handleDownload = async (formatType: 'docx' | 'xlsx' | 'both') => {
    if (!selectedCustomer) {
      toast({
        title: 'Validation Error',
        description: 'Please select a customer first.',
        variant: 'destructive',
      });
      return;
    }

    if (yearTransactions.length === 0) {
      toast({
        title: 'Empty Dataset',
        description: `This customer has no transactions recorded for the year ${selectedYear}.`,
        variant: 'destructive',
      });
      return;
    }

    if (formatType === 'docx') setIsDownloadingDocx(true);
    else if (formatType === 'xlsx') setIsDownloadingXlsx(true);
    else setIsDownloadingBoth(true);

    try {
      if (formatType === 'both') {
        // Download DOCX then XLSX
        await fetchAndTriggerDownload('docx');
        await new Promise((r) => setTimeout(r, 400));
        await fetchAndTriggerDownload('xlsx');
      } else {
        await fetchAndTriggerDownload(formatType);
      }

      // Log download to Firestore for billing tracking ($500 for single, $1000 for both)
      if (firestore) {
        try {
          const downloadRef = doc(collection(firestore, 'declaration_downloads'));
          await setDoc(downloadRef, {
            id: downloadRef.id,
            format: formatType,
            charge: formatType === 'both' ? 1000 : 500,
            customerId: selectedCustomer.id,
            customerName: selectedCustomer.name,
            year: selectedYear,
            createdAt: serverTimestamp(),
            userName: user?.displayName || user?.email || 'System',
            userId: user?.uid || 'unknown',
          });
        } catch (e) {
          console.error("Failed to log declaration download in billing:", e);
        }
      }

      toast({
        title: 'Download Successful',
        description: formatType === 'both'
          ? `Word Declaration and Excel Statement compiled & downloaded (Charged GYD $1,000).`
          : `Your ${formatType.toUpperCase()} file has been compiled and downloaded (Charged GYD $500).`,
      });

    } catch (err: any) {
      console.error(err);
      toast({
        title: 'Compilation Failed',
        description: err?.message || 'There was a problem generating the document. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDownloadingDocx(false);
      setIsDownloadingXlsx(false);
      setIsDownloadingBoth(false);
    }
  };

  const isAnyDownloading = isDownloadingDocx || isDownloadingXlsx || isDownloadingBoth;

  return (
    <div className="space-y-6">
      {/* Active Project ID & Pricing Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border border-border/20 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-sm">
        <div>
          <h1 className="text-xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">Yearly Declarations</h1>
          <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">Generate formal Word certificates and Excel statement ledgers.</p>
        </div>
        <div className="flex items-center gap-3">
          <PricingSheet highlightCategory="declaration" />
          <div className="flex items-center gap-2 pl-2 border-l border-border/20">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Active DB:</span>
            <Badge variant="outline" className="font-mono text-[10px] bg-primary/5 text-primary border-primary/20">
              {firestore?.app?.options?.projectId || 'Unknown'}
            </Badge>
          </div>
        </div>
      </div>

      {/* Top Selection Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        {/* Customer Select Card */}
        <Card className="lg:col-span-2 border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6">
          <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4">
            <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Select Customer</CardTitle>
            <CardDescription className="text-xs mt-0.5">Filter by name or TIN to select a customer profile.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 space-y-4">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search customers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white/60 dark:bg-zinc-900/60 border border-border/40 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
              />
            </div>

            {/* Customer List Radio Grid */}
            <div className="max-h-[220px] overflow-y-auto space-y-1.5 pr-1">
              {isCustomersLoading ? (
                <div className="space-y-2 py-2">
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                </div>
              ) : filteredCustomers.length > 0 ? (
                filteredCustomers.map((customer) => {
                  const isSelected = selectedCustomerId === customer.id;
                  return (
                    <div
                      key={customer.id}
                      onClick={() => setSelectedCustomerId(customer.id)}
                      className={cn(
                        'flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer',
                        isSelected 
                          ? 'border-primary/50 bg-primary/5 shadow-sm text-primary' 
                          : 'border-border/20 hover:border-border/40 hover:bg-zinc-100/50 dark:hover:bg-zinc-900/50'
                      )}
                    >
                      <div className="flex flex-col">
                        <span className="text-xs font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                          {customer.name}
                        </span>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                          <span>TIN: {customer.tin || 'N/A'}</span>
                          <span>•</span>
                          <span>{customer.idType || 'ID'}: {customer.idNumber || 'N/A'}</span>
                        </div>
                      </div>
                      {isSelected && (
                        <Badge className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5">
                          Active
                        </Badge>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-6 text-xs text-muted-foreground">
                  No customers found matching &quot;{searchQuery}&quot;
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Declaration Configuration Card */}
        <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between">
          <div>
            <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4">
              <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Configuration</CardTitle>
              <CardDescription className="text-xs mt-0.5">Determine declaration period.</CardDescription>
            </CardHeader>
            <CardContent className="p-0 space-y-4">
              {/* Year Select buttons */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">Reporting Calendar Year</label>
                <div className="grid grid-cols-3 gap-2">
                  {years.map((y) => (
                    <Button
                      key={y}
                      type="button"
                      variant={selectedYear === y ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedYear(y)}
                      className={cn(
                        'rounded-xl font-bold text-xs h-9 transition-all',
                        selectedYear === y ? 'shadow-sm' : 'border-border/40'
                      )}
                    >
                      <Calendar className="mr-1.5 h-3.5 w-3.5" />
                      {y}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Selected Customer Status info card */}
              <div className="p-3 bg-white/40 dark:bg-zinc-900/30 border border-border/20 rounded-xl space-y-1">
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Active Customer:</p>
                <p className="text-xs font-black text-zinc-800 dark:text-zinc-200">
                  {selectedCustomer ? selectedCustomer.name : 'None Selected'}
                </p>
                {selectedCustomer && (
                  <p className="text-[10px] text-muted-foreground truncate">
                    {selectedCustomer.address || 'No address specified'}
                  </p>
                )}
              </div>
            </CardContent>
          </div>
        </Card>
      </div>

      {/* Main Content Pane */}
      {selectedCustomer ? (
        <div className="space-y-6 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Stats Metrics Display */}
            <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6">
              <div className="flex flex-col justify-between h-full space-y-4">
                <CardHeader className="p-0 pb-4 border-b border-border/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">
                        {selectedYear} Summary Aggregation
                      </CardTitle>
                      <CardDescription className="text-xs mt-0.5">Aggregated purchase metrics for this tax year.</CardDescription>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {sdGroups.length > 0 && (
                        <Badge variant="outline" className="text-xs font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                          {sdGroups.length} {sdGroups.length === 1 ? 'SD Sheet' : 'SD Sheets'}
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-xs font-mono font-bold bg-primary/5 text-primary border-primary/20">
                        {yearTransactions.length} Orders
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-0 space-y-3">
                  <div className="flex justify-between items-center py-2.5 border-b border-border/10">
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-amber-500" />
                      <span className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400">Total Gold Volume</span>
                    </div>
                    <span className="text-sm font-black text-zinc-900 dark:text-zinc-50">
                      {stats.dwt.toFixed(2)} dwt <span className="text-xs text-muted-foreground font-normal">({(stats.dwt * 1.55517).toFixed(2)} g)</span>
                    </span>
                  </div>

                  <div className="flex justify-between items-center py-2.5 border-b border-border/10">
                    <div className="flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-emerald-500" />
                      <span className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400">Gross Sales Value</span>
                    </div>
                    <span className="text-sm font-black text-zinc-900 dark:text-zinc-50">{formatCurrency(stats.gross)}</span>
                  </div>

                  <div className="flex justify-between items-center py-2.5 border-b border-border/10">
                    <div className="flex items-center gap-2">
                      <Percent className="h-4 w-4 text-rose-500" />
                      <span className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400">Royalty Paid (5.0%)</span>
                    </div>
                    <span className="text-sm font-black text-zinc-900 dark:text-zinc-50">{formatCurrency(stats.royalty)}</span>
                  </div>

                  <div className="flex justify-between items-center py-2.5 border-b border-border/10">
                    <div className="flex items-center gap-2">
                      <Percent className="h-4 w-4 text-blue-500" />
                      <span className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400">withholding Tax Paid (2.5%)</span>
                    </div>
                    <span className="text-sm font-black text-zinc-900 dark:text-zinc-50">{formatCurrency(stats.tax)}</span>
                  </div>

                  <div className="flex justify-between items-center py-2.5 border-b border-border/10">
                    <div className="flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-primary" />
                      <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200">Net Value Received</span>
                    </div>
                    <span className="text-base font-black text-primary">{formatCurrency(stats.net)}</span>
                  </div>
                </CardContent>
              </div>
            </Card>

            {/* Document Compilation Download Center */}
            <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between">
              <div>
                <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Document Center</CardTitle>
                    <CardDescription className="text-xs mt-0.5">Generate formal certificate downloads & ledgers.</CardDescription>
                  </div>
                  <PricingSheet highlightCategory="declaration" />
                </CardHeader>
                <CardContent className="p-0 space-y-3">
                  <div className="flex flex-col gap-3">
                    {/* DOCX button */}
                    <div className="p-3.5 bg-white/50 dark:bg-zinc-900/40 border border-border/20 rounded-2xl flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="text-left">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">Word Declaration</p>
                            <Badge variant="outline" className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20">
                              GYD $500
                            </Badge>
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5">Formal certificate for submission to GRA.</p>
                        </div>
                      </div>
                      <Button
                        onClick={() => handleDownload('docx')}
                        disabled={isAnyDownloading || isTxLoading || yearTransactions.length === 0}
                        className="rounded-xl font-bold text-xs shrink-0"
                        size="sm"
                      >
                        {isDownloadingDocx ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Compile DOCX'
                        )}
                      </Button>
                    </div>

                    {/* XLSX button */}
                    <div className="p-3.5 bg-white/50 dark:bg-zinc-900/40 border border-border/20 rounded-2xl flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          <FileSpreadsheet className="h-4 w-4" />
                        </div>
                        <div className="text-left">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">Excel Statement Ledger</p>
                            <Badge variant="outline" className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20">
                              GYD $500
                            </Badge>
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {sdGroups.length > 1
                              ? `Separate Excel tab per SD (${sdGroups.length} sheets: ${sdGroups.map(g => g.sdNumber).join(', ')}).`
                              : sdGroups.length === 1
                                ? `Official GGB yearly breakdown with SD ${sdGroups[0].sdNumber} in header.`
                                : 'Official GGB yearly transaction breakdown.'}
                          </p>
                        </div>
                      </div>
                      <Button
                        onClick={() => handleDownload('xlsx')}
                        disabled={isAnyDownloading || isTxLoading || yearTransactions.length === 0}
                        variant="secondary"
                        className="rounded-xl font-bold text-xs border border-border/40 shrink-0"
                        size="sm"
                      >
                        {isDownloadingXlsx ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Compile XLSX'
                        )}
                      </Button>
                    </div>

                    {/* BUNDLE: Both DOCX + XLSX */}
                    <div className="p-3.5 bg-primary/5 border border-primary/30 rounded-2xl flex items-center justify-between gap-3 ring-1 ring-primary/10">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20">
                          <Files className="h-4 w-4" />
                        </div>
                        <div className="text-left">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">Download Both (Bundle)</p>
                            <Badge variant="default" className="text-[10px] font-bold bg-primary text-primary-foreground">
                              GYD $1,000 ($500 + $500)
                            </Badge>
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-0.5">Simultaneously download Word Declaration & Excel Ledger.</p>
                        </div>
                      </div>
                      <Button
                        onClick={() => handleDownload('both')}
                        disabled={isAnyDownloading || isTxLoading || yearTransactions.length === 0}
                        className="rounded-xl font-bold text-xs shrink-0 shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                        size="sm"
                      >
                        {isDownloadingBoth ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            <span>Download Both</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </div>
            </Card>
          </div>

          {/* Transactions list layout */}
          <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6">
            <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4">
              <CardTitle className="text-xs font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">
                Transactions Ledger ({selectedYear})
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                List of all gold purchase records logged for this selected period.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {isTxLoading ? (
                <div className="space-y-2 py-4">
                  <Skeleton className="h-8 w-full rounded-lg" />
                  <Skeleton className="h-8 w-full rounded-lg" />
                </div>
              ) : yearTransactions.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-border/20">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-zinc-100 dark:bg-zinc-900 border-b border-border/20 font-black text-zinc-500 dark:text-zinc-400">
                        <th className="p-3 text-center">Date</th>
                        <th className="p-3 text-center">SD Number</th>
                        <th className="p-3">District</th>
                        <th className="p-3">Location</th>
                        <th className="p-3 text-right">Weight (DWT)</th>
                        <th className="p-3 text-right">Gross (G$)</th>
                        <th className="p-3 text-right">Royalty (5%)</th>
                        <th className="p-3 text-right">Tax (2.5%)</th>
                        <th className="p-3 text-right text-primary">Net Payout</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/10 font-medium">
                      {sdGroups.map((group, groupIdx) => (
                        <Fragment key={group.sdNumber}>
                          <tr className="bg-primary/5 dark:bg-primary/10 border-y border-border/30">
                            <td colSpan={9} className="px-3 py-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Badge variant="outline" className="text-[10px] font-mono font-black bg-background border-primary/30 text-primary">
                                    Sheet {groupIdx + 1}
                                  </Badge>
                                  <span className="text-xs font-black text-zinc-900 dark:text-zinc-100">
                                    SD Number: <span className="font-mono">{group.sdNumber === 'Unspecified' ? 'N/A' : group.sdNumber}</span>
                                  </span>
                                </div>
                                <span className="text-[11px] font-semibold text-muted-foreground">
                                  {group.transactions.length} {group.transactions.length === 1 ? 'transaction' : 'transactions'}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {group.transactions.map((tx) => {
                            const amountDwt = Number(tx.amountDwt || 0);
                            let txGrossVal = 0;
                            if (tx.g !== undefined && tx.g !== null && Number(tx.g) > 0) {
                              txGrossVal = Number(tx.g);
                            } else if (amountDwt > 0 && tx.grossDwt && Number(tx.grossDwt) > 0) {
                              const gDwt = Number(tx.grossDwt);
                              txGrossVal = gDwt > 100000 && amountDwt < 5 ? gDwt : (amountDwt * gDwt);
                            } else if (tx.grossDwt && Number(tx.grossDwt) > 0) {
                              txGrossVal = Number(tx.grossDwt);
                            } else if (tx.total && Number(tx.total) > 0) {
                              txGrossVal = Math.round((Number(tx.total) / 0.925) * 100) / 100;
                            }

                            const txRoyaltyVal = Number(tx.r || 0) || (txGrossVal * 0.05);
                            const txTaxVal = Number(tx.t || 0) || (txGrossVal * 0.025);
                            const txNetVal = Number(tx.total || 0) || (txGrossVal - txRoyaltyVal - txTaxVal);

                            return (
                              <tr key={tx.id} className="hover:bg-zinc-100/50 dark:hover:bg-zinc-900/50 transition-colors">
                                <td className="p-3 text-center text-muted-foreground">{tx.date}</td>
                                <td className="p-3 text-center font-mono font-bold text-zinc-800 dark:text-zinc-200">
                                  {tx.sdNumber || 'N/A'}
                                </td>
                                <td className="p-3">{tx.district || 'N/A'}</td>
                                <td className="p-3 text-muted-foreground">{tx.location || 'N/A'}</td>
                                <td className="p-3 text-right font-mono font-bold">{amountDwt.toFixed(2)}</td>
                                <td className="p-3 text-right font-mono">{formatCurrency(txGrossVal)}</td>
                                <td className="p-3 text-right font-mono text-rose-500">{formatCurrency(txRoyaltyVal)}</td>
                                <td className="p-3 text-right font-mono text-blue-500">{formatCurrency(txTaxVal)}</td>
                                <td className="p-3 text-right font-mono font-bold text-primary">{formatCurrency(txNetVal)}</td>
                              </tr>
                            );
                          })}
                          <tr className="bg-zinc-100/70 dark:bg-zinc-900/70 border-t border-border/30 font-black">
                            <td colSpan={4} className="p-2.5 text-right text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                              SD {group.sdNumber === 'Unspecified' ? 'N/A' : group.sdNumber} Subtotal
                            </td>
                            <td className="p-2.5 text-right font-mono">{group.stats.dwt.toFixed(2)}</td>
                            <td className="p-2.5 text-right font-mono">{formatCurrency(group.stats.gross)}</td>
                            <td className="p-2.5 text-right font-mono text-rose-500">{formatCurrency(group.stats.royalty)}</td>
                            <td className="p-2.5 text-right font-mono text-blue-500">{formatCurrency(group.stats.tax)}</td>
                            <td className="p-2.5 text-right font-mono text-primary">{formatCurrency(group.stats.net)}</td>
                          </tr>
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-8 text-xs text-muted-foreground border border-dashed border-border/40 rounded-xl">
                  No gold transactions recorded for {selectedCustomer.name} in {selectedYear}.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="border-dashed border-border/40 bg-zinc-50/20 dark:bg-zinc-950/20 p-12 text-center rounded-2xl">
          <Award className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-40" />
          <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-widest">No Customer Active</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            Select a customer from the lookups panel to compile yearly declarations and statements.
          </p>
        </Card>
      )}
    </div>
  );
}
