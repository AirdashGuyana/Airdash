'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Eye,
  TrendingUp,
  Scale,
  Receipt
} from 'lucide-react';
import { Transaction, Customer } from '@/lib/types';
import { 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  format, 
  isSameMonth, 
  isSameDay,
  subMonths,
  addMonths,
  subYears,
  addYears
} from 'date-fns';
import Link from 'next/link';

interface AnalyticsCalendarProps {
  transactions: Transaction[];
  customers: Customer[] | null;
}

export default function AnalyticsCalendar({ transactions, customers }: AnalyticsCalendarProps) {
  const [zoomLevel, setZoomLevel] = useState<'year' | 'month'>('month');
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  // Safe Date parsing helper
  const safeParseDate = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    try {
      let date: Date;
      if (dateStr.includes('.')) {
        const parts = dateStr.split('.');
        date = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
      } else {
        date = new Date(dateStr);
      }
      return isNaN(date.getTime()) ? null : date;
    } catch {
      return null;
    }
  };

  // Group transactions for performant lookup
  const groupedData = useMemo(() => {
    const daily: { [key: string]: { sales: number; count: number; dwt: number; txs: Transaction[] } } = {};
    const monthly: { [key: string]: { sales: number; count: number; dwt: number } } = {};

    transactions.forEach(tx => {
      const date = safeParseDate(tx.date);
      if (!date) return;

      const dayKey = format(date, 'yyyy-MM-dd');
      const monthKey = format(date, 'yyyy-MM');

      // Daily
      if (!daily[dayKey]) {
        daily[dayKey] = { sales: 0, count: 0, dwt: 0, txs: [] };
      }
      daily[dayKey].sales += tx.total;
      daily[dayKey].count += 1;
      daily[dayKey].dwt += tx.amountDwt || 0;
      daily[dayKey].txs.push(tx);

      // Monthly
      if (!monthly[monthKey]) {
        monthly[monthKey] = { sales: 0, count: 0, dwt: 0 };
      }
      monthly[monthKey].sales += tx.total;
      monthly[monthKey].count += 1;
      monthly[monthKey].dwt += tx.amountDwt || 0;
    });

    return { daily, monthly };
  }, [transactions]);

  // Year Navigation
  const handlePrevYear = () => setCurrentDate(subYears(currentDate, 1));
  const handleNextYear = () => setCurrentDate(addYears(currentDate, 1));

  // Month Navigation
  const handlePrevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const handleNextMonth = () => setCurrentDate(addMonths(currentDate, 1));

  // Day list helper for calendar grid
  const daysInMonthGrid = useMemo(() => {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(monthStart);
    const gridStart = startOfWeek(monthStart);
    const gridEnd = endOfWeek(monthEnd);

    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentDate]);

  const monthsArray = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const formatCurrency = (val: number) => {
    if (val >= 1000000) return `$${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `$${(val / 1000).toFixed(0)}K`;
    return `$${val}`;
  };

  const selectedDayKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedDayData = groupedData.daily[selectedDayKey];

  return (
    <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-xl overflow-hidden">
      {/* Apple-style Widget Header */}
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-3 sm:space-y-0 pb-6 border-b border-border/20">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/10">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base font-black tracking-tight text-zinc-900 dark:text-zinc-50">
              Stats Calendar
            </CardTitle>
          </div>
        </div>

        {/* iOS-Style Segmented Picker */}
        <div className="inline-flex p-0.5 bg-zinc-100 dark:bg-zinc-900 rounded-lg border border-border/40 self-end sm:self-auto">
          <button
            onClick={() => setZoomLevel('year')}
            className={`px-4 py-1 text-xs font-semibold rounded-md transition-all ${
              zoomLevel === 'year'
                ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100 font-bold'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
            }`}
          >
            Year
          </button>
          <button
            onClick={() => setZoomLevel('month')}
            className={`px-4 py-1 text-xs font-semibold rounded-md transition-all ${
              zoomLevel === 'month'
                ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100 font-bold'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
            }`}
          >
            Month
          </button>
        </div>
      </CardHeader>
      
      <CardContent className="p-6">
        {/* Navigation Toolbar */}
        <div className="flex items-center justify-between mb-6">
          {zoomLevel === 'year' && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={handlePrevYear} className="h-8 w-8 rounded-lg">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm font-black text-zinc-800 dark:text-zinc-100">{format(currentDate, 'yyyy')}</span>
              <Button variant="outline" size="icon" onClick={handleNextYear} className="h-8 w-8 rounded-lg">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
          {zoomLevel === 'month' && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={handlePrevMonth} className="h-8 w-8 rounded-lg">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm font-black text-zinc-800 dark:text-zinc-100">{format(currentDate, 'MMMM yyyy')}</span>
              <Button variant="outline" size="icon" onClick={handleNextMonth} className="h-8 w-8 rounded-lg">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {/* YEARLY VIEW DISPLAY */}
        {zoomLevel === 'year' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {monthsArray.map((mName, mIdx) => {
              const monthKey = `${format(currentDate, 'yyyy')}-${String(mIdx + 1).padStart(2, '0')}`;
              const data = groupedData.monthly[monthKey] || { sales: 0, count: 0, dwt: 0 };
              const hasData = data.count > 0;

              return (
                <div 
                  key={mName}
                  onClick={() => {
                    const nextDate = new Date(currentDate.getFullYear(), mIdx, 1);
                    setCurrentDate(nextDate);
                    setZoomLevel('month');
                  }}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between min-h-[110px] ${
                    hasData 
                      ? 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700' 
                      : 'bg-zinc-50/50 dark:bg-zinc-900/20 border-zinc-100 dark:border-zinc-900 hover:border-zinc-200 dark:hover:border-zinc-800'
                  }`}
                >
                  <div className="font-extrabold text-sm text-zinc-800 dark:text-zinc-100">{mName}</div>
                  
                  {hasData ? (
                    <div className="space-y-1.5 mt-3">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Sales</span>
                        <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">{formatCurrency(data.sales)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Gold Weight</span>
                        <span className="text-xs font-black text-amber-500">{data.dwt.toFixed(1)} dwt</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Transactions</span>
                        <span className="text-xs font-black text-zinc-700 dark:text-zinc-300">{data.count}</span>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-600 mt-2 font-medium">No activity</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* MONTHLY SPLIT VIEW DISPLAY */}
        {zoomLevel === 'month' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch min-h-[580px]">
            {/* Calendar Grid (Col Span 8) */}
            <div className="lg:col-span-8 flex flex-col justify-between h-full space-y-3">
              <div className="w-full">
                {/* Weekdays Row */}
                <div className="grid grid-cols-7 text-center text-[10px] font-black tracking-widest text-zinc-400 dark:text-zinc-500 mb-2">
                  <div>SUN</div>
                  <div>MON</div>
                  <div>TUE</div>
                  <div>WED</div>
                  <div>THU</div>
                  <div>FRI</div>
                  <div>SAT</div>
                </div>
                
                {/* Grid Cells with Larger Cells & Circular Value Pills */}
                <div className="grid grid-cols-7 gap-1.5">
                  {daysInMonthGrid.map((day) => {
                    const isCurrentMonth = isSameMonth(day, currentDate);
                    const isToday = isSameDay(day, new Date());
                    const isSelected = isSameDay(day, selectedDate);
                    const dayKey = format(day, 'yyyy-MM-dd');
                    const data = groupedData.daily[dayKey];
                    const hasData = data && data.count > 0;

                    return (
                      <div
                        key={dayKey}
                        onClick={() => setSelectedDate(day)}
                        className={`min-h-[52px] sm:min-h-[105px] p-1 sm:p-2 rounded-lg sm:rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between items-stretch ${
                          !isCurrentMonth 
                            ? 'opacity-25 bg-transparent border-transparent pointer-events-none' 
                            : isSelected
                              ? 'bg-amber-500/10 border-amber-500/40 shadow-sm'
                              : hasData
                                ? 'bg-zinc-100/60 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/50 dark:hover:bg-zinc-800/80'
                                : 'bg-white dark:bg-zinc-900/30 border-zinc-100 dark:border-zinc-900/60 hover:bg-zinc-100/50 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        {/* Day Number bubble */}
                        <div className="flex justify-center sm:justify-between items-center w-full">
                          <span className={`text-[10px] sm:text-[11px] font-extrabold w-[18px] h-[18px] sm:w-5 sm:h-5 flex items-center justify-center rounded-full transition-all ${
                            isToday 
                              ? 'bg-red-500 text-white font-black' 
                              : isSelected 
                                ? 'bg-amber-500 text-zinc-950 font-black'
                                : 'text-zinc-800 dark:text-zinc-200'
                          }`}>
                            {format(day, 'd')}
                          </span>
                        </div>
                        
                        {/* Value indicators: Dots on mobile, full pills on desktop */}
                        {hasData && isCurrentMonth && (
                          <>
                            {/* Mobile Dot Indicators */}
                            <div className="flex sm:hidden justify-center gap-0.5 mt-0.5">
                              {data.sales > 0 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                              {data.dwt > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                              {data.count > 0 && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                            </div>

                            {/* Desktop Full Pills */}
                            <div className="hidden sm:flex space-y-1 mt-1.5 w-full flex-col">
                              {data.sales > 0 && (
                                <span className="w-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-[9px] px-1.5 py-0.5 rounded-full border border-emerald-500/10 text-center block truncate">
                                  {formatCurrency(data.sales)}
                                </span>
                              )}
                              {data.dwt > 0 && (
                                <span className="w-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-extrabold text-[9px] px-1.5 py-0.5 rounded-full border border-amber-500/10 text-center block truncate">
                                  {data.dwt.toFixed(1)} dwt
                                </span>
                              )}
                              {data.count > 0 && (
                                <span className="w-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-extrabold text-[9px] px-1.5 py-0.5 rounded-full border border-blue-500/10 text-center block truncate">
                                  {data.count} tx
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Event Day Detail Panel (Col Span 4) - Equal Height Split */}
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-border/20 pt-6 lg:pt-0 lg:pl-8 flex flex-col justify-between h-full">
              <div className="text-left space-y-4 flex flex-col h-full w-full">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">Selected Date</span>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-zinc-50">
                    {format(selectedDate, 'EEEE, MMM d, yyyy')}
                  </h3>
                </div>

                {selectedDayData && selectedDayData.count > 0 ? (
                  <div className="space-y-4 flex-1 flex flex-col justify-start">
                    {/* Compact Day Metrics Grid */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/10 text-center">
                        <div className="flex justify-center text-emerald-500 mb-0.5">
                          <TrendingUp className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 uppercase">Sales</span>
                        <div className="text-xs font-black text-zinc-800 dark:text-zinc-100 mt-0.5">
                          {formatCurrency(selectedDayData.sales)}
                        </div>
                      </div>
                      
                      <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/10 text-center">
                        <div className="flex justify-center text-amber-500 mb-0.5">
                          <Scale className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 uppercase">Gold</span>
                        <div className="text-xs font-black text-zinc-800 dark:text-zinc-100 mt-0.5">
                          {selectedDayData.dwt.toFixed(1)} dwt
                        </div>
                      </div>
                      
                      <div className="p-2.5 rounded-xl bg-blue-500/5 border border-blue-500/10 text-center">
                        <div className="flex justify-center text-blue-500 mb-0.5">
                          <Receipt className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-[9px] font-bold text-zinc-400 dark:text-zinc-500 uppercase">Volume</span>
                        <div className="text-xs font-black text-zinc-800 dark:text-zinc-100 mt-0.5">
                          {selectedDayData.count}
                        </div>
                      </div>
                    </div>

                    {/* Apple iCal Style Event List with Scrolling */}
                    <div className="space-y-2 flex-1 flex flex-col min-h-0">
                      <span className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest block">Transactions</span>
                      <div className="space-y-2 overflow-y-auto flex-1 max-h-[360px] pr-1">
                        {selectedDayData.txs.map(tx => (
                          <div 
                            key={tx.id}
                            className="p-3 bg-white dark:bg-zinc-900 border border-zinc-150 dark:border-zinc-800/80 rounded-xl flex items-center justify-between border-l-4 border-l-amber-500 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors shadow-sm"
                          >
                            <div className="flex-1 min-w-0 pr-2">
                              <p className="text-xs font-black text-zinc-800 dark:text-zinc-200 truncate">{tx.customerName}</p>
                              <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">SD: {tx.sdNumber} | ID: {tx.id}</p>
                            </div>
                            <div className="text-right flex items-center gap-3 shrink-0">
                              <div>
                                <p className="text-xs font-black text-zinc-900 dark:text-zinc-50">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(tx.total)}</p>
                                <p className="text-[10px] text-amber-500 font-bold">{(tx.amountDwt || 0).toFixed(2)} dwt</p>
                              </div>
                              <Button asChild size="icon" variant="ghost" className="h-7 w-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                                <Link href={`/customers/${tx.customerId}`}>
                                  <Eye className="h-3.5 w-3.5" />
                                </Link>
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center rounded-xl bg-zinc-100/50 dark:bg-zinc-900/30 border border-dashed border-border/40 flex-1 flex items-center justify-center">
                    <p className="text-xs text-zinc-400 dark:text-zinc-500 font-bold">No transactions on this date</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
