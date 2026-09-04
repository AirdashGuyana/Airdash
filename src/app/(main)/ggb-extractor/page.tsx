'use client';

import { useEffect, useRef, useState, useMemo, Fragment } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useDoc } from '@/firebase/firestore/use-doc';
import { collection, doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { Customer, Transaction } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Loader2, 
  FileSpreadsheet, 
  Search, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  X, 
  FolderOpen,
  ChevronRight,
  ChevronDown
} from 'lucide-react';
import { format, parse, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { PricingSheet } from '@/components/pricing-sheet';

function parseAddress(address: string = '') {
  if (!address) return { lot: '', street: '', town: '', region: '' };

  const addressLower = address.toLowerCase();

  // 1. Determine region number
  let region = '';
  const regionRegex = /(?:region|reg\.?|r|rg)\s*(\d+)/i;
  const match = address.match(regionRegex);
  if (match && match[1]) {
    region = match[1];
  }

  // 2. Determine town
  let town = '';
  // Check our known town map first
  const GUYANA_TOWNS_MAP: { [key: string]: { town: string; region: string } } = {
    'mahdia': { town: 'Mahdia', region: '8' },
    'bartica': { town: 'Bartica', region: '7' },
    'linden': { town: 'Linden', region: '10' },
    'georgetown': { town: 'Georgetown', region: '4' },
    'lethem': { town: 'Lethem', region: '9' },
    'mabaruma': { town: 'Mabaruma', region: '1' },
    'anna regina': { town: 'Anna Regina', region: '2' },
    'vreed-en-hoop': { town: 'Vreed-en-Hoop', region: '3' },
    'charity': { town: 'Charity', region: '2' },
    'new amsterdam': { town: 'New Amsterdam', region: '6' },
    'corriverton': { town: 'Corriverton', region: '6' },
    'rose hall': { town: 'Rose Hall', region: '6' },
  };

  let matchedKey = '';
  for (const key of Object.keys(GUYANA_TOWNS_MAP)) {
    if (addressLower.includes(key)) {
      town = GUYANA_TOWNS_MAP[key].town;
      matchedKey = key;
      if (!region) {
        region = GUYANA_TOWNS_MAP[key].region;
      }
      break;
    }
  }

  // Split by comma to help structure fallback
  const parts = address.split(',').map((s) => s.trim());

  // If no town matched from the map, try to get it from the parts
  if (!town) {
    if (parts.length > 2) {
      town = parts[parts.length - 2];
    } else if (parts.length === 2) {
      if (region && parts[1].toLowerCase().includes(region)) {
        town = parts[0];
      } else {
        town = parts[0];
      }
    } else {
      town = parts[0];
    }
  }

  // If no region matched from regex, try to extract last part digits
  if (!region && parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    const digits = lastPart.replace(/\D/g, '');
    if (digits) {
      region = digits;
    }
  }

  // 3. Determine street (exclude town and region parts from it)
  const filteredParts = parts.filter((part) => {
    const partLower = part.toLowerCase();
    if (partLower.includes('region') || partLower.includes('reg') || (region && partLower === region)) {
      return false;
    }
    if (town && partLower.includes(town.toLowerCase())) {
      return false;
    }
    if (matchedKey && partLower.includes(matchedKey)) {
      return false;
    }
    return true;
  });

  const street = filteredParts.join(', ');

  return {
    lot: '',
    street,
    town,
    region,
  };
}

function parseDistrict(district: string = ''): string {
  if (!district) return '';
  const clean = district.trim().toLowerCase();
  
  // Try to find a standard number digit
  const numMatch = clean.match(/\d+/);
  if (numMatch) return numMatch[0];

  // Try to find Roman numerals mapping
  const romanMap: { [key: string]: string } = {
    'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'v': '5', 'vi': '6',
    'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6'
  };
  
  for (const [roman, num] of Object.entries(romanMap)) {
    if (clean === roman || clean.endsWith(' ' + roman) || clean.endsWith('-' + roman)) {
      return num;
    }
  }

  return '';
}

const getStructuredAddress = (tx: any) => {
  if (tx.addressStructured) {
    return {
      lot: tx.addressStructured.lot || '',
      street: tx.addressStructured.street || '',
      town: tx.addressStructured.town || '',
      region: tx.addressStructured.region || ''
    };
  }
  return parseAddress(tx.address);
};

export default function GGBExtractorPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  // Load Firestore data
  const { data: customers, isLoading: areCustomersLoading } = useCollection<Customer>(
    useMemoFirebase(() => firestore ? collection(firestore, 'customers') : null, [firestore])
  );

  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(
    useMemoFirebase(() => firestore ? collection(firestore, 'transactions') : null, [firestore])
  );

  const { data: injections, isLoading: areInjectionsLoading } = useCollection<any>(
    useMemoFirebase(() => firestore ? collection(firestore, 'ggb_injections') : null, [firestore])
  );

  // States
  const [searchQuery, setSearchQuery] = useState('');
  const [extractNumber, setExtractNumber] = useState(() => {
    const today = new Date();
    return `TR/${format(today, 'dd/MM/yyyy')}`;
  });
  const [selectedTxs, setSelectedTxs] = useState<Transaction[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [expandedRecordIds, setExpandedRecordIds] = useState<string[]>([]);

  const sortedInjections = useMemo(() => {
    if (!injections) return [];
    return [...injections].sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeB - timeA;
    });
  }, [injections]);

  const draftRef = useMemoFirebase(() => firestore ? doc(firestore, 'queues', 'ggb_draft') : null, [firestore]);
  const { data: draft } = useDoc<any>(draftRef);

  // Auto-load draft selection on mount
  useEffect(() => {
    if (draft && draft.transactionIds && draft.transactionIds.length > 0 && !draftLoaded && transactions && transactions.length > 0 && selectedTxs.length === 0) {
      const draftTxs = draft.transactionIds
        .map((id: string) => transactions.find((t) => t.id === id))
        .filter(Boolean) as Transaction[];
      
      if (draftTxs.length > 0) {
        setSelectedTxs(draftTxs);
        if (draft.extractNumber) {
          setExtractNumber(draft.extractNumber);
        }
        setDraftLoaded(true);
        toast({
          title: 'Draft selection loaded',
          description: `Successfully restored ${draftTxs.length} transactions in draft queue.`
        });
      }
    }
  }, [draft, transactions, draftLoaded, selectedTxs.length, toast]);

  const handleSaveDraft = async () => {
    if (!firestore) return;
    setIsSavingDraft(true);
    try {
      const draftRef = doc(firestore, 'queues', 'ggb_draft');
      await setDoc(draftRef, {
        transactionIds: selectedTxs.map((t) => t.id),
        extractNumber,
        updatedAt: serverTimestamp(),
      });
      toast({
        title: 'Draft selection saved',
        description: `Successfully saved ${selectedTxs.length} transactions as draft.`
      });
    } catch (error) {
      console.error('Draft save failed:', error);
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: (error as Error).message || 'Failed to save draft selection.'
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleEditAddress = async (txId: string, customerId: string, field: 'lot' | 'street' | 'town', value: string) => {
    if (!firestore) return;

    // Find the target transaction from selectedTxs
    const targetTx = selectedTxs.find((t) => t.id === txId);
    if (!targetTx) return;

    const currentAddr = getStructuredAddress(targetTx);
    const updatedAddr = {
      ...currentAddr,
      [field]: value
    };

    // Compile new address string
    let compiled = '';
    const lotStr = updatedAddr.lot.trim();
    const streetStr = updatedAddr.street.trim();
    const townStr = updatedAddr.town.trim();
    const regionStr = updatedAddr.region.trim();

    if (lotStr) {
      compiled += `Lot ${lotStr}, `;
    }
    compiled += `${streetStr}, ${townStr}`;
    if (regionStr) {
      compiled += `, Region ${regionStr}`;
    }

    // Update local state for all transactions belonging to this customer
    const updatedSelected = selectedTxs.map((t) => {
      if (t.customerId === customerId) {
        return {
          ...t,
          address: compiled,
          addressStructured: updatedAddr
        };
      }
      return t;
    });
    setSelectedTxs(updatedSelected);

    // Save to Firestore non-blockingly on edit change
    try {
      const customerRef = doc(firestore, 'customers', customerId);
      await updateDoc(customerRef, {
        address: compiled,
        addressStructured: updatedAddr
      });

      // Update the transaction in database as well
      const txRef = doc(firestore, 'transactions', txId);
      await updateDoc(txRef, {
        address: compiled,
        addressStructured: updatedAddr
      });
      
      // Also update any other transactions in selectedTxs belonging to this customer in DB
      const otherTxPromises = selectedTxs
        .filter((t) => t.customerId === customerId && t.id !== txId)
        .map((t) => updateDoc(doc(firestore, 'transactions', t.id), {
          address: compiled,
          addressStructured: updatedAddr
        }));
      await Promise.all(otherTxPromises);
      
    } catch (error) {
      console.error("Failed to persist edited address:", error);
    }
  };

  // Parse transaction date correctly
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

  // Filter transactions for Left Column (excluding already selected ones)
  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];

    let list = [...transactions];

    // 1. Exclude already selected transactions
    list = list.filter((tx) => !selectedTxs.some((s) => s.id === tx.id));

    // 2. Search query filter (by Transaction ID/number, Customer Name, or SD Number)
    if (searchQuery.trim()) {
      const queryLower = searchQuery.toLowerCase().trim();
      list = list.filter((tx) => {
        const txIdMatches = String(tx.id || '').toLowerCase().includes(queryLower);
        const nameMatches = String(tx.customerName || '').toLowerCase().includes(queryLower);
        const sdMatches = String(tx.sdNumber || '').toLowerCase().includes(queryLower);
        return txIdMatches || nameMatches || sdMatches;
      });
    }

    // Sort: Newest transactions first for easy selection
    list.sort((a, b) => {
      const dateA = safeParseDate(a.date);
      const dateB = safeParseDate(b.date);
      if (!dateA || !dateB) return 0;
      return dateB.getTime() - dateA.getTime();
    });

    return list;
  }, [transactions, selectedTxs, searchQuery]);

  // Toggle selection
  const handleToggleSelect = (tx: Transaction) => {
    const isSelected = selectedTxs.some((t) => t.id === tx.id);
    if (isSelected) {
      setSelectedTxs(selectedTxs.filter((t) => t.id !== tx.id));
    } else {
      setSelectedTxs([...selectedTxs, tx]);
    }
  };

  // Select all filtered transactions (convenience feature)
  const handleSelectAllFiltered = () => {
    const newSelections = [...selectedTxs];
    filteredTransactions.forEach((tx) => {
      if (!newSelections.some((t) => t.id === tx.id)) {
        newSelections.push(tx);
      }
    });
    setSelectedTxs(newSelections);
    toast({
      title: 'Added matches',
      description: `Added all ${filteredTransactions.length} filtered transactions to the queue.`,
    });
  };

  // Move in queue helper
  const handleMove = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === selectedTxs.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const updated = [...selectedTxs];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setSelectedTxs(updated);
  };

  // Currency utility
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  };

  // Cumulative selected metrics
  const { totalDwt, totalGrams, totalOz, totalAmount } = useMemo(() => {
    let dwt = 0;
    let amount = 0;
    selectedTxs.forEach((tx) => {
      dwt += Number(tx.amountDwt || 0);
      amount += Number(tx.total || 0);
    });

    return {
      totalDwt: dwt,
      totalGrams: dwt * 1.55517384,
      totalOz: dwt / 20,
      totalAmount: amount
    };
  }, [selectedTxs]);

  // API Call to generate and download Excel
  const handleInjectAndDownload = async () => {
    if (selectedTxs.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No transactions selected',
        description: 'Please select at least one transaction to inject.'
      });
      return;
    }

    setIsExtracting(true);
    try {
      const response = await fetch('/api/ggb-extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transactions: selectedTxs,
          extractNumber,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to generate extract');
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      const formattedDwt = Number(totalDwt.toFixed(2));
      const sanitizedExtract = extractNumber.replace(/[\/\\?%*:|"<>]/g, '_');
      link.download = `${formattedDwt} dwt_${sanitizedExtract}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      toast({
        title: 'Excel generated!',
        description: `Successfully injected ${selectedTxs.length} transactions into the GGB spreadsheet.`
      });

      // Save injection batch log to Firestore history list
      if (firestore) {
        const historyRef = doc(collection(firestore, 'ggb_injections'));
        const customerNamesSummary = selectedTxs.map((t) => t.customerName).slice(0, 3).join(', ') + (selectedTxs.length > 3 ? '...' : '');
        await setDoc(historyRef, {
          id: historyRef.id,
          extractNumber,
          transactionIds: selectedTxs.map((t) => t.id),
          transactionsCount: selectedTxs.length,
          totalDwt,
          totalAmount,
          summary: customerNamesSummary,
          createdAt: serverTimestamp(),
        });

        // Automatically create a corresponding ledger entry in accounting_ledger
        const ledgerRef = doc(firestore, 'accounting_ledger', historyRef.id);
        let totalTaxRoyalty = 0;
        selectedTxs.forEach((tx) => {
          totalTaxRoyalty += Number(tx.r || 0) + Number(tx.t || 0);
        });

        await setDoc(ledgerRef, {
          id: historyRef.id,
          sheetNumber: '',
          date: format(new Date(), 'yyyy-MM-dd'),
          amountDwt: Number(totalDwt.toFixed(2)),
          taxRoyalty: Number(totalTaxRoyalty.toFixed(2)),
          total: Number(totalAmount.toFixed(2)),
          totalSold: 0,
          profit: -Number(totalAmount.toFixed(2)),
          createdAt: serverTimestamp(),
          isAutomated: true,
        });
      }

      // Reset local state & flag
      setSelectedTxs([]);
      setDraftLoaded(false);

      // Clear draft on successful excel sheet generation in Firestore
      if (firestore) {
        const draftRef = doc(firestore, 'queues', 'ggb_draft');
        await setDoc(draftRef, {
          transactionIds: [],
          extractNumber: '',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      console.error('Injection error:', error);
      toast({
        variant: 'destructive',
        title: 'Extraction failed',
        description: (error as Error).message || 'Something went wrong.'
      });
    } finally {
      setIsExtracting(false);
    }
  };

  const isLoading = areCustomersLoading || areTransactionsLoading || areInjectionsLoading;

  if (isLoading) {
    return (
      <div className="flex h-[80vh] w-full items-center justify-center p-8">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-12 w-12 animate-spin text-emerald-600" />
          <p className="text-sm text-muted-foreground animate-pulse font-medium">Loading transaction records...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-10 pt-4">
      {/* Top Header & Pricing Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border border-border/20 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-sm">
        <div>
          <h1 className="text-xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">GGB Batch Injector</h1>
          <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">Stage and pre-fill transactions into official Guyana Gold Board spreadsheets.</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20">
            GYD $800 / batch
          </Badge>
          <PricingSheet highlightCategory="ggb" />
        </div>
      </div>

      {/* Two Column Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: All Transactions */}
        <div className="md:col-span-5 space-y-6 md:sticky md:top-6 self-start">
          <Card className="border-emerald-800/20 bg-card/60 backdrop-blur-md shadow-lg overflow-hidden">
            <CardHeader className="border-b border-border/40 pb-4 bg-muted/20">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-bold">Source Transactions</CardTitle>
                  <CardDescription className="text-xs">Find and select transactions to queue</CardDescription>
                </div>
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                  {filteredTransactions.length} available
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              
              {/* Search and Filters */}
              <div className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by ID or customer..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 bg-background/50 border-emerald-800/10 focus-visible:ring-emerald-700"
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex gap-2 justify-end pt-1">
                  {searchQuery && (
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => setSearchQuery('')}
                      className="text-xs h-7 py-1 px-2 border-emerald-800/20 hover:bg-emerald-500/10"
                    >
                      Clear Search
                    </Button>
                  )}
                  <Button 
                    size="sm"
                    onClick={handleSelectAllFiltered}
                    disabled={filteredTransactions.length === 0}
                    className="text-xs h-7 py-1 px-2 bg-emerald-800 hover:bg-emerald-700 text-white"
                  >
                    Select All Matching
                  </Button>
                </div>
              </div>

              {/* Transactions List */}
              <ScrollArea className="h-[550px] pr-2">
                {filteredTransactions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground space-y-2">
                    <FolderOpen className="h-10 w-10 stroke-1" />
                    <p className="text-sm font-semibold">No available transactions</p>
                    <p className="text-xs max-w-xs">All matching records are selected or filters exclude them.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredTransactions.map((tx) => {
                      return (
                        <div
                          key={tx.id}
                          onClick={() => handleToggleSelect(tx)}
                          className="p-3 rounded-xl border border-emerald-800/10 hover:border-emerald-600/45 hover:bg-emerald-500/5 transition-all cursor-pointer select-none flex items-start justify-between gap-3 group relative overflow-hidden"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-muted-foreground">#{tx.id}</span>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs font-semibold text-emerald-600 font-mono">SD: {tx.sdNumber || 'N/A'}</span>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs font-medium text-muted-foreground">{tx.date}</span>
                            </div>
                            <h3 className="font-bold text-sm truncate pr-4">{tx.customerName}</h3>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <span className="text-muted-foreground">Gold: <strong className="text-foreground">{tx.amountDwt} dwt</strong></span>
                              {tx.purity && (
                                <>
                                  <span className="text-muted-foreground">•</span>
                                  <span className="text-muted-foreground">Purity: <strong className="text-foreground">{tx.purity}%</strong></span>
                                </>
                              )}
                              <span className="text-muted-foreground">•</span>
                              <span className="text-muted-foreground">Total: <strong className="text-emerald-700 font-semibold">{formatCurrency(tx.total)}</strong></span>
                            </div>
                          </div>

                          <div className="flex flex-col items-end justify-center h-full self-stretch min-h-[50px]">
                            <div className="w-7 h-7 rounded-full border border-emerald-800/20 group-hover:border-emerald-600 transition-all flex items-center justify-center text-xs text-muted-foreground font-semibold group-hover:bg-emerald-500/10 group-hover:text-emerald-600">
                              <ChevronRight className="h-4 w-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>

            </CardContent>
          </Card>
        </div>

        {/* Right Column: Selected Queue & excel mapping */}
        <div className="md:col-span-7 space-y-6">
          
          {/* Injector Settings & Config */}
          <Card className="border-emerald-800/20 bg-card/60 backdrop-blur-md shadow-lg">
            <CardHeader className="pb-3 border-b border-border/40 bg-muted/15">
              <CardTitle className="text-sm font-bold text-muted-foreground">Spreadsheet Configuration</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex flex-col sm:flex-row items-end gap-4">
                <div className="space-y-1.5 flex-1 w-full">
                  <label className="text-xs font-semibold text-muted-foreground">Extract ID / Number (Row 2)</label>
                  <Input
                    type="text"
                    value={extractNumber}
                    onChange={(e) => setExtractNumber(e.target.value)}
                    placeholder="e.g. TR/18/07/2026"
                    className="font-mono text-sm bg-background/50 border-emerald-800/10 focus-visible:ring-emerald-700 w-full"
                  />
                </div>
                <div className="flex gap-2 w-full sm:w-auto flex-wrap">
                  {selectedTxs.length > 0 && (
                    <>
                      <Button 
                        variant="outline" 
                        onClick={handleSaveDraft}
                        disabled={isSavingDraft}
                        className="border-emerald-500/20 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs h-10 px-4 flex items-center gap-1.5"
                      >
                        {isSavingDraft ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderOpen className="h-3.5 w-3.5" />}
                        Save Draft
                      </Button>
                      <Button 
                        variant="outline" 
                        onClick={async () => {
                          setSelectedTxs([]);
                          setDraftLoaded(false);
                          if (firestore) {
                            const draftRef = doc(firestore, 'queues', 'ggb_draft');
                            await setDoc(draftRef, {
                              transactionIds: [],
                              extractNumber: '',
                              updatedAt: serverTimestamp(),
                            });
                          }
                          toast({ title: 'Queue & Draft Cleared' });
                        }}
                        className="border-destructive/20 hover:bg-destructive/10 text-destructive text-xs h-10 px-4"
                      >
                        Clear Queue
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Queue & Target Excel Sheet Cells */}
          <Card className="border-emerald-800/20 bg-card/60 backdrop-blur-md shadow-lg overflow-hidden">
            <CardHeader className="border-b border-border/40 pb-4 bg-muted/20">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-bold">Injection Plan Preview</CardTitle>
                  <CardDescription className="text-xs">Mapped spreadsheet rows and execution queue</CardDescription>
                </div>
                <Badge className="bg-emerald-600/10 text-emerald-600 border-emerald-500/20 font-semibold">
                  {selectedTxs.length} selected
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {selectedTxs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground space-y-3">
                  <FileSpreadsheet className="h-12 w-12 stroke-1 text-emerald-800/40" />
                  <div>
                    <p className="text-sm font-semibold">Spreadsheet queue is empty</p>
                    <p className="text-xs max-w-xs mt-1">Select transactions from the left column to stage them for sheet injection.</p>
                  </div>
                </div>
              ) : (
                <div className="w-full">
                  {/* Excel Sheet Layout Table */}
                  <div className="overflow-auto max-h-[480px] w-full border-t border-border/40 scrollbar-thin">
                    <div className="min-w-[2000px]">
                      <table className="w-full border-collapse text-left text-xs font-mono select-none">
                        <thead>
                          <tr className="bg-muted/65 text-muted-foreground text-center border-b border-border/60">
                            <th className="p-2 border-r font-bold w-14 bg-muted/80 sticky left-0 z-20">Row</th>
                            <th className="p-2 border-r font-bold w-24">A</th>
                            <th className="p-2 border-r font-bold w-24">B</th>
                            <th className="p-2 border-r font-bold w-44">C</th>
                            <th className="p-2 border-r font-bold w-28">D</th>
                            <th className="p-2 border-r font-bold w-28">E</th>
                            <th className="p-2 border-r font-bold w-16">F</th>
                            <th className="p-2 border-r font-bold w-40">G</th>
                            <th className="p-2 border-r font-bold w-28">H</th>
                            <th className="p-2 border-r font-bold w-16">I</th>
                            <th className="p-2 border-r font-bold w-20">J</th>
                            <th className="p-2 border-r font-bold w-20">K</th>
                            <th className="p-2 border-r font-bold w-28">L</th>
                            <th className="p-2 border-r font-bold w-20">M</th>
                            <th className="p-2 border-r font-bold w-20">N</th>
                            <th className="p-2 border-r font-bold w-20">O</th>
                            <th className="p-2 border-r font-bold w-20">P</th>
                            <th className="p-2 border-r font-bold w-24">Q</th>
                            <th className="p-2 border-r font-bold w-28">R</th>
                            <th className="p-2 border-r font-bold w-24">S</th>
                            <th className="p-2 border-r font-bold w-28">T</th>
                            <th className="p-2 border-r font-bold w-28">U</th>
                            <th className="p-2 border-r font-bold w-28">V</th>
                            <th className="p-2 border-r font-bold w-28">W</th>
                            <th className="p-2 font-bold w-28 sticky right-0 bg-background/95 backdrop-blur-sm z-20 shadow-[-4px_0_12px_rgba(0,0,0,0.05)]">Actions</th>
                          </tr>
                          <tr className="bg-muted/40 text-muted-foreground text-center border-b border-border/40 text-[10px]">
                            <th className="p-2 border-r font-semibold bg-muted/60 sticky left-0 z-20">Index</th>
                            <th className="p-2 border-r font-semibold">Date</th>
                            <th className="p-2 border-r font-semibold">Receipt №</th>
                            <th className="p-2 border-r font-semibold">Name of Client</th>
                            <th className="p-2 border-r font-semibold">ID/Passport №</th>
                            <th className="p-2 border-r font-semibold">T.I.N NO.</th>
                            <th className="p-2 border-r font-semibold">Lot</th>
                            <th className="p-2 border-r font-semibold">Street</th>
                            <th className="p-2 border-r font-semibold">Town</th>
                            <th className="p-2 border-r font-semibold">Region</th>
                            <th className="p-2 border-r font-semibold">District</th>
                            <th className="p-2 border-r font-semibold">Source</th>
                            <th className="p-2 border-r font-semibold">License/SD</th>
                            <th className="p-2 border-r font-semibold">Grams</th>
                            <th className="p-2 border-r font-semibold">Oz</th>
                            <th className="p-2 border-r font-semibold">Dwt</th>
                            <th className="p-2 border-r font-semibold">Grn</th>
                            <th className="p-2 border-r font-semibold">Price/Fix</th>
                            <th className="p-2 border-r font-semibold">Payout Factor</th>
                            <th className="p-2 border-r font-semibold">ER</th>
                            <th className="p-2 border-r font-semibold">Gross GYD</th>
                            <th className="p-2 border-r font-semibold">Royalty GYD</th>
                            <th className="p-2 border-r font-semibold">Tax GYD</th>
                            <th className="p-2 border-r font-semibold">Total GYD</th>
                            <th className="p-2 font-semibold sticky right-0 bg-background/95 backdrop-blur-sm z-20 shadow-[-4px_0_12px_rgba(0,0,0,0.05)]">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/30">
                          {selectedTxs.map((tx, index) => {
                            const addr = getStructuredAddress(tx);
                            const districtNum = parseDistrict(tx.district);
                            const payoutFactor = tx.purity ? (tx.purity > 1 ? tx.purity / 100 : tx.purity).toFixed(4) : 'SPONGE';
                            
                            return (
                              <tr key={tx.id} className="hover:bg-muted/5 transition-colors border-b border-border/30 text-xs">
                                <td className="p-2 border-r text-center font-bold bg-muted/40 sticky left-0 z-10">{9 + index}</td>
                                <td className="p-2 border-r truncate max-w-[110px]" title={tx.date}>{tx.date}</td>
                                <td className="p-2 border-r font-mono truncate max-w-[90px]" title={tx.id}>{tx.id}</td>
                                <td className="p-2 border-r font-bold text-foreground uppercase truncate max-w-[180px]" title={tx.customerName}>{tx.customerName}</td>
                                <td className="p-2 border-r truncate max-w-[110px]" title={tx.idNumber || ''}>{tx.idNumber || ''}</td>
                                <td className="p-2 border-r truncate max-w-[110px]" title={tx.tin || ''}>{tx.tin || ''}</td>
                                <td className="p-0 border-r text-center w-16">
                                   <input
                                     type="text"
                                     value={addr.lot}
                                     onChange={(e) => handleEditAddress(tx.id, tx.customerId, 'lot', e.target.value)}
                                     className="w-full h-8 bg-transparent border-0 focus:ring-1 focus:ring-emerald-500 font-mono text-xs text-center p-1 uppercase focus:bg-background/90"
                                   />
                                 </td>
                                 <td className="p-0 border-r w-40">
                                   <input
                                     type="text"
                                     value={addr.street}
                                     onChange={(e) => handleEditAddress(tx.id, tx.customerId, 'street', e.target.value)}
                                     className="w-full h-8 bg-transparent border-0 focus:ring-1 focus:ring-emerald-500 font-mono text-xs p-2 uppercase focus:bg-background/90"
                                   />
                                 </td>
                                 <td className="p-0 border-r w-28">
                                   <input
                                     type="text"
                                     value={addr.town}
                                     onChange={(e) => handleEditAddress(tx.id, tx.customerId, 'town', e.target.value)}
                                     className="w-full h-8 bg-transparent border-0 focus:ring-1 focus:ring-emerald-500 font-mono text-xs p-2 uppercase focus:bg-background/90"
                                   />
                                 </td>
                                <td className="p-2 border-r text-center">{addr.region}</td>
                                <td className="p-2 border-r text-center">{districtNum}</td>
                                <td className="p-2 border-r text-center text-muted-foreground bg-muted/5">Shop</td>
                                <td className="p-2 border-r font-mono truncate max-w-[110px]" title={tx.sdNumber || ''}>{tx.sdNumber || ''}</td>
                                <td className="p-2 border-r text-muted-foreground text-center bg-muted/5">-</td>
                                <td className="p-2 border-r text-muted-foreground text-center bg-muted/5">-</td>
                                <td className="p-2 border-r text-right font-bold text-emerald-400 bg-emerald-500/5">{Number(tx.amountDwt || 0).toFixed(2)}</td>
                                <td className="p-2 border-r text-muted-foreground text-center bg-muted/5">-</td>
                                <td className="p-2 border-r text-right">{tx.usRate || ''}</td>
                                <td className="p-2 border-r text-center font-bold text-amber-500/90">{payoutFactor}</td>
                                <td className="p-2 border-r text-right">{Number(tx.er || 0).toFixed(2)}</td>
                                <td className="p-2 border-r text-right">{Number(tx.g || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td className="p-2 border-r text-right">{Number(tx.r || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td className="p-2 border-r text-right">{Number(tx.t || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td className="p-2 border-r text-right font-extrabold text-white bg-white/5">{Number(tx.total || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td className="p-2 text-center sticky right-0 bg-background/95 backdrop-blur-sm z-10 shadow-[-4px_0_12px_rgba(0,0,0,0.05)]">
                                  <div className="flex gap-1 justify-center">
                                    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={index === 0} onClick={() => handleMove(index, 'up')} title="Move Up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                                    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={index === selectedTxs.length - 1} onClick={() => handleMove(index, 'down')} title="Move Down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:bg-destructive/10" onClick={() => handleToggleSelect(tx)} title="Remove"><Trash2 className="h-3.5 w-3.5" /></Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Overall Totals Footer Row */}
                  <div className="bg-emerald-950/20 px-4 py-4 border-t-2 border-emerald-850 text-sm font-bold grid grid-cols-12 gap-3 items-start text-emerald-100">
                    <div className="col-span-2 text-xs uppercase tracking-wider text-emerald-400 font-extrabold pt-1">
                      Overall Totals
                    </div>
                    <div className="col-span-3 text-xs text-muted-foreground pt-1">
                      {selectedTxs.length} transaction{selectedTxs.length > 1 ? 's' : ''} selected
                    </div>
                    <div className="col-span-3 font-semibold text-xs text-muted-foreground pt-1">
                      Excel Rows: 9 - {9 + selectedTxs.length - 1}
                    </div>
                    <div className="col-span-4 text-right">
                      <div className="font-mono text-base font-black text-emerald-400">
                        {totalDwt.toFixed(2)} dwt
                      </div>
                      <div className="text-xs font-normal text-muted-foreground mt-0.5 font-mono">
                        {totalGrams.toFixed(2)}g / {totalOz.toFixed(4)}oz
                      </div>
                      <div className="text-lg font-black text-white mt-1">
                        {formatCurrency(totalAmount)}
                      </div>
                    </div>
                  </div>

                  {/* Actions footer */}
                  <div className="p-4 bg-muted/20 border-t border-border/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <p className="text-xs text-muted-foreground leading-normal max-w-sm text-center sm:text-left">
                      Pressing the injection button downloads a spreadsheet based on <strong>excel/ggb.xlsx</strong> template. Selected rows will populate cells starting from Row 9.
                    </p>
                    <Button
                      onClick={handleInjectAndDownload}
                      disabled={isExtracting}
                      className="bg-emerald-800 hover:bg-emerald-700 text-white font-semibold shadow-md flex items-center justify-center gap-2 py-4 px-6 rounded-lg active:scale-95 transition-all w-full sm:w-auto"
                    >
                      {isExtracting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-white" />
                          Injecting...
                        </>
                      ) : (
                        <>
                          <FileSpreadsheet className="h-4 w-4 text-emerald-200" />
                          Inject & Download
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

        </div>

      </div>

      <Card className="border-emerald-800/20 bg-card/60 backdrop-blur-md shadow-lg overflow-hidden mt-8">
        <CardHeader className="border-b border-border/40 pb-4 bg-muted/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-bold">Injection History</CardTitle>
              <CardDescription className="text-xs">Review past spreadsheet injection batches and restore selections if needed</CardDescription>
            </div>
            <Badge variant="outline" className="bg-muted text-muted-foreground border-border">
              {sortedInjections.length} record{sortedInjections.length !== 1 ? 's' : ''}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {sortedInjections.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground space-y-2">
              <FileSpreadsheet className="h-10 w-10 stroke-1 opacity-55 animate-pulse" />
              <p className="text-sm font-semibold">No injection history found</p>
              <p className="text-xs">Injected batches will appear here after clicking "Inject & Download".</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs font-mono select-none">
                <thead>
                  <tr className="bg-muted/45 text-muted-foreground text-[10px] border-b border-border/40">
                    <th className="p-3 w-10"></th>
                    <th className="p-3 font-semibold">Date / Time</th>
                    <th className="p-3 font-semibold">Extract ID</th>
                    <th className="p-3 font-semibold">Customers Summary</th>
                    <th className="p-3 font-semibold text-center">Receipts</th>
                    <th className="p-3 font-semibold text-right">Gold (dwt)</th>
                    <th className="p-3 font-semibold text-right">Total Payout</th>
                    <th className="p-3 font-semibold text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {sortedInjections.map((record) => {
                    const dateFormatted = record.createdAt?.seconds 
                      ? format(new Date(record.createdAt.seconds * 1000), 'dd MMM yyyy, h:mm a')
                      : 'N/A';
                    
                    const isExpanded = expandedRecordIds.includes(record.id);

                    const recordTxs = (record.transactionIds || [])
                      .map((id: string) => transactions?.find((t) => t.id === id))
                      .filter(Boolean) as Transaction[];

                    return (
                      <Fragment key={record.id}>
                        <tr 
                          className="hover:bg-muted/5 transition-colors border-b border-border/30 cursor-pointer"
                          onClick={() => {
                            setExpandedRecordIds(prev => 
                              prev.includes(record.id) 
                                ? prev.filter(id => id !== record.id) 
                                : [...prev, record.id]
                            );
                          }}
                        >
                          <td className="p-3 text-center">
                            <Button variant="ghost" size="icon" className="h-6 w-6">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-emerald-500 animate-pulse" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              )}
                            </Button>
                          </td>
                          <td className="p-3 text-muted-foreground">{dateFormatted}</td>
                          <td className="p-3 font-bold text-foreground">{record.extractNumber}</td>
                          <td className="p-3 text-muted-foreground max-w-[250px] truncate" title={record.summary}>{record.summary}</td>
                          <td className="p-3 text-center font-bold">{record.transactionsCount}</td>
                          <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400">{Number(record.totalDwt || 0).toFixed(2)} dwt</td>
                          <td className="p-3 text-right font-bold text-foreground">{formatCurrency(record.totalAmount || 0)}</td>
                          <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => {
                                const restored = record.transactionIds
                                  .map((id: string) => transactions?.find((t) => t.id === id))
                                  .filter(Boolean) as Transaction[];
                                
                                if (restored.length > 0) {
                                  setSelectedTxs(restored);
                                  setExtractNumber(record.extractNumber);
                                  toast({
                                    title: 'Queue restored',
                                    description: `Loaded ${restored.length} transactions from extract ${record.extractNumber} into active queue.`,
                                  });
                                } else {
                                  toast({
                                    variant: 'destructive',
                                    title: 'Restore failed',
                                    description: 'Target transactions are no longer available in the database.',
                                  });
                                }
                              }}
                              className="text-xs h-7 py-1 px-2 border border-emerald-800/10 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            >
                              Restore to Queue
                            </Button>
                          </td>
                        </tr>
                        
                        {isExpanded && (
                          <tr className="bg-muted/5">
                            <td colSpan={8} className="p-4 border-b border-border/40 bg-muted/5 max-w-0 w-full">
                              <div className="flex flex-col gap-2 w-full">
                                <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider pl-1">
                                  Transactions inside Extract: {record.extractNumber}
                                </p>
                                
                                {recordTxs.length === 0 ? (
                                  <p className="text-xs text-muted-foreground p-3 bg-background border rounded-lg">
                                    Detailed transactions for this extract batch are no longer available.
                                  </p>
                                ) : (
                                  <div className="overflow-x-auto w-full border rounded-xl bg-background shadow-inner max-h-[300px] scrollbar-thin">
                                    <div className="min-w-[1800px]">
                                      <table className="w-full border-collapse text-left text-xs font-mono select-none">
                                        <thead>
                                          <tr className="bg-muted/65 text-muted-foreground text-center border-b border-border/40 text-[10px]">
                                            <th className="p-2 border-r font-semibold w-14">Index</th>
                                            <th className="p-2 border-r font-semibold w-24">Date</th>
                                            <th className="p-2 border-r font-semibold w-24">Receipt №</th>
                                            <th className="p-2 border-r font-semibold w-40">Name of Client</th>
                                            <th className="p-2 border-r font-semibold w-28">ID/Passport №</th>
                                            <th className="p-2 border-r font-semibold w-28">T.I.N NO.</th>
                                            <th className="p-2 border-r font-semibold w-16">Lot</th>
                                            <th className="p-2 border-r font-semibold w-28">Street</th>
                                            <th className="p-2 border-r font-semibold w-28">Town</th>
                                            <th className="p-2 border-r font-semibold w-16">Region</th>
                                            <th className="p-2 border-r font-semibold w-20">District</th>
                                            <th className="p-2 border-r font-semibold w-20">Source</th>
                                            <th className="p-2 border-r font-semibold w-24">License/SD</th>
                                            <th className="p-2 border-r font-semibold w-20">Dwt</th>
                                            <th className="p-2 border-r font-semibold w-20">Price/Fix</th>
                                            <th className="p-2 border-r font-semibold w-20">Payout Factor</th>
                                            <th className="p-2 border-r font-semibold w-20">ER</th>
                                            <th className="p-2 border-r font-semibold w-24">Gross GYD</th>
                                            <th className="p-2 border-r font-semibold w-24">Royalty GYD</th>
                                            <th className="p-2 border-r font-semibold w-24">Tax GYD</th>
                                            <th className="p-2 font-semibold w-24">Total GYD</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/30">
                                          {recordTxs.map((tx, idx) => {
                                            const addr = getStructuredAddress(tx);
                                            const districtNum = parseDistrict(tx.district);
                                            const purityFactor = tx.purity 
                                              ? (tx.purity > 1 ? tx.purity / 100 : tx.purity).toFixed(4) 
                                              : 'SPONGE';
                                            
                                            return (
                                              <tr key={tx.id} className="hover:bg-muted/5 transition-colors border-b border-border/30 text-[11px] text-center">
                                                <td className="p-2 border-r font-bold bg-muted/20">{idx + 1}</td>
                                                <td className="p-2 border-r text-left">{tx.date}</td>
                                                <td className="p-2 border-r font-mono">{tx.id}</td>
                                                <td className="p-2 border-r text-left font-bold text-foreground uppercase truncate max-w-[150px]" title={tx.customerName}>{tx.customerName}</td>
                                                <td className="p-2 border-r">{tx.idNumber || '—'}</td>
                                                <td className="p-2 border-r">{tx.tin || '—'}</td>
                                                <td className="p-2 border-r uppercase">{addr.lot || '—'}</td>
                                                <td className="p-2 border-r uppercase text-left truncate max-w-[120px]" title={addr.street || ''}>{addr.street || '—'}</td>
                                                <td className="p-2 border-r uppercase text-left">{addr.town || '—'}</td>
                                                <td className="p-2 border-r">{addr.region || '—'}</td>
                                                <td className="p-2 border-r">{districtNum}</td>
                                                <td className="p-2 border-r text-muted-foreground">Shop</td>
                                                <td className="p-2 border-r font-mono text-left truncate max-w-[100px]" title={tx.sdNumber || ''}>{tx.sdNumber || '—'}</td>
                                                <td className="p-2 border-r text-right font-bold text-emerald-600 dark:text-emerald-400">{Number(tx.amountDwt || 0).toFixed(2)}</td>
                                                <td className="p-2 border-r text-right">{tx.usRate || '—'}</td>
                                                <td className="p-2 border-r font-bold text-amber-500/90">{purityFactor}</td>
                                                <td className="p-2 border-r text-right">{Number(tx.er || 0).toFixed(2)}</td>
                                                <td className="p-2 border-r text-right">{Number(tx.g || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                                <td className="p-2 border-r text-right">{Number(tx.r || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                                <td className="p-2 border-r text-right">{Number(tx.t || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                                <td className="p-2 text-right font-extrabold text-foreground">{Number(tx.total || 0).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
