'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, orderBy, doc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction, CompanyProfile } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useDoc } from '@/firebase/firestore/use-doc';
import { FileText, FileSpreadsheet, Loader2, Calendar, Search, Award, Scale, DollarSign, Percent } from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function DeclarationsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [isDownloadingXlsx, setIsDownloadingXlsx] = useState(false);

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

  // Filter and aggregate transactions for selected year
  const { yearTransactions, stats } = useMemo(() => {
    if (!rawTransactions) return { yearTransactions: [], stats: { dwt: 0, gross: 0, royalty: 0, tax: 0, net: 0 } };

    const filtered = rawTransactions.filter(tx => {
      const txDate = safeParseDate(tx.date);
      return txDate ? txDate.getFullYear() === selectedYear : false;
    });

    // Sort by date descending in JavaScript client-side
    const sorted = [...filtered].sort((a, b) => {
      const dateA = safeParseDate(a.date)?.getTime() || 0;
      const dateB = safeParseDate(b.date)?.getTime() || 0;
      return dateB - dateA;
    });

    let dwt = 0;
    let gross = 0;
    let royalty = 0;
    let tax = 0;
    let net = 0;

    sorted.forEach(tx => {
      dwt += tx.amountDwt || 0;
      gross += tx.grossDwt || 0;
      royalty += tx.r || 0;
      tax += tx.t || 0;
      net += tx.total || 0;
    });

    return {
      yearTransactions: sorted,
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

  // Trigger download api bridge
  const handleDownload = async (formatType: 'docx' | 'xlsx') => {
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

    const setLoader = formatType === 'docx' ? setIsDownloadingDocx : setIsDownloadingXlsx;
    setLoader(true);

    try {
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

      // Read filename from headers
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

      toast({
        title: 'Download Successful',
        description: `Your ${formatType.toUpperCase()} file has been compiled and downloaded.`,
      });

    } catch (err: any) {
      console.error(err);
      toast({
        title: 'Compilation Failed',
        description: 'There was a problem generating the document. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoader(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Active Project ID Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border border-border/20 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl">
        <div>
          <h1 className="text-xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">Yearly Declarations</h1>
          <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">Generate Word certificates and Excel statement ledgers.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Active DB Project:</span>
          <Badge variant="outline" className="font-mono text-[10px] bg-primary/5 text-primary border-primary/20">
            {firestore?.app?.options?.projectId || 'Unknown'}
          </Badge>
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
                className="pl-9 pr-4 py-2 w-full text-sm rounded-xl border border-border/40 bg-white/40 dark:bg-zinc-900/30 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/40 transition"
              />
            </div>

            {/* Customers list grid */}
            {isCustomersLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto divide-y divide-border/20 border border-border/20 rounded-xl bg-white/30 dark:bg-zinc-900/10">
                {filteredCustomers.length > 0 ? (
                  filteredCustomers.map(customer => (
                    <button
                      key={customer.id}
                      onClick={() => {
                        setSelectedCustomerId(customer.id);
                        setSearchQuery('');
                      }}
                      className={cn(
                        "w-full text-left px-4 py-2.5 text-xs font-bold transition-all flex items-center justify-between hover:bg-zinc-100 dark:hover:bg-zinc-850",
                        selectedCustomerId === customer.id && "bg-primary/10 text-primary dark:text-primary border-l-2 border-primary"
                      )}
                    >
                      <span className="truncate">{customer.name}</span>
                      <span className="text-[10px] text-muted-foreground">TIN: {customer.tin || 'N/A'}</span>
                    </button>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground text-center py-4">No customers match search criteria</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Year Select Card */}
        <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between">
          <div>
            <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4">
              <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Select Calendar Year</CardTitle>
              <CardDescription className="text-xs mt-0.5">Determine declaration period.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="flex flex-col gap-3">
                {years.map(yr => (
                  <button
                    key={yr}
                    onClick={() => setSelectedYear(yr)}
                    className={cn(
                      "w-full py-2 px-4 rounded-xl text-xs font-black border border-border/20 flex items-center justify-between transition-all",
                      selectedYear === yr
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-white/40 dark:bg-zinc-900/20 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    )}
                  >
                    <span>{yr} Calendar Year</span>
                    <Calendar className="h-4 w-4 opacity-70" />
                  </button>
                ))}
              </div>
            </CardContent>
          </div>
        </Card>
      </div>

      {/* Selected Data Report Console */}
      {selectedCustomer ? (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Summary details list */}
            <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-6 flex flex-col justify-between">
              <div>
                <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4">
                  <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">
                    Declaration Summary - {selectedYear}
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    TIN: {selectedCustomer.tin || 'N/A'} | Identification: {selectedCustomer.idType} {selectedCustomer.idNumber}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 space-y-3.5">
                  <div className="flex justify-between items-center py-2.5 border-b border-border/10">
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-amber-500" />
                      <span className="text-xs font-extrabold text-zinc-600 dark:text-zinc-400">Total Gold Supplied</span>
                    </div>
                    <span className="text-sm font-black text-zinc-900 dark:text-zinc-50">
                      {stats.dwt.toFixed(2)} dwt ({ (stats.dwt * 1.55517).toFixed(2) }g)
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
                <CardHeader className="p-0 pb-4 border-b border-border/20 mb-4">
                  <CardTitle className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">Document Center</CardTitle>
                  <CardDescription className="text-xs mt-0.5">Generate formal certificate downloads.</CardDescription>
                </CardHeader>
                <CardContent className="p-0 space-y-4">
                  <div className="flex flex-col gap-4">
                    {/* DOCX button */}
                    <div className="p-4 bg-white/40 dark:bg-zinc-900/30 border border-border/20 rounded-2xl flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/10">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">Word Declaration Document</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">Formal certificate certificate for submission to GRA.</p>
                        </div>
                      </div>
                      <Button
                        onClick={() => handleDownload('docx')}
                        disabled={isDownloadingDocx || isTxLoading || yearTransactions.length === 0}
                        className="rounded-xl font-bold text-xs"
                        size="sm"
                      >
                        {isDownloadingDocx ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Compile Docx'
                        )}
                      </Button>
                    </div>

                    {/* XLSX button */}
                    <div className="p-4 bg-white/40 dark:bg-zinc-900/30 border border-border/20 rounded-2xl flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/10">
                          <FileSpreadsheet className="h-5 w-5" />
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">Excel Transaction Ledger</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">Full spreadsheet statement of individual orders.</p>
                        </div>
                      </div>
                      <Button
                        onClick={() => handleDownload('xlsx')}
                        disabled={isDownloadingXlsx || isTxLoading || yearTransactions.length === 0}
                        variant="secondary"
                        className="rounded-xl font-bold text-xs border border-border/40"
                        size="sm"
                      >
                        {isDownloadingXlsx ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Compile Xlsx'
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
                    <tbody className="divide-y divide-border/10">
                      {yearTransactions.map(tx => (
                        <tr key={tx.id} className="hover:bg-zinc-100/50 dark:hover:bg-zinc-850/30">
                          <td className="p-3 text-center font-semibold">{tx.date}</td>
                          <td className="p-3 text-center font-mono">{tx.sdNumber}</td>
                          <td className="p-3 font-semibold">{tx.district}</td>
                          <td className="p-3 text-muted-foreground">{tx.location || 'N/A'}</td>
                          <td className="p-3 text-right font-black">{tx.amountDwt.toFixed(2)}</td>
                          <td className="p-3 text-right font-semibold">{formatCurrency(tx.grossDwt)}</td>
                          <td className="p-3 text-right text-rose-500 font-semibold">{formatCurrency(tx.r || 0)}</td>
                          <td className="p-3 text-right text-blue-500 font-semibold">{formatCurrency(tx.t || 0)}</td>
                          <td className="p-3 text-right text-primary font-black">{formatCurrency(tx.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center border border-dashed border-border/40 rounded-xl bg-zinc-100/40 dark:bg-zinc-900/10">
                  <p className="text-xs text-zinc-400 dark:text-zinc-500 font-bold">No transactions found for the year {selectedYear}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-md p-12 text-center">
          <p className="text-sm text-zinc-400 dark:text-zinc-500 font-black">
            Select a customer from the lookups panel to compile yearly declarations and statements.
          </p>
        </Card>
      )}
    </div>
  );
}
