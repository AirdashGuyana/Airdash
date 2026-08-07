'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface PerformanceChartProps {
  data: {
    daily: any[];
    weekly: any[];
    monthly: any[];
    yearly: any[];
  };
}

type MetricType = 'sales' | 'transactions' | 'gold';
type PeriodType = 'daily' | 'weekly' | 'monthly' | 'yearly';

export default function PerformanceChart({ data }: PerformanceChartProps) {
  const [metric, setMetric] = useState<MetricType>('sales');
  const [period, setPeriod] = useState<PeriodType>('monthly');

  // Select appropriate dataset
  const activeData = data[period] || [];

  // Configuration details based on metric type
  const metricConfigs = {
    sales: {
      color: '#10b981',
      gradientId: 'salesGrad',
      label: 'Sales Volume',
      yAxisFormatter: (value: number) => {
        if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
        if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`;
        return `$${value}`;
      },
      tooltipFormatter: (value: number) => 
        new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
    },
    transactions: {
      color: '#3b82f6',
      gradientId: 'txGrad',
      label: 'Transactions Count',
      yAxisFormatter: (value: number) => String(value),
      tooltipFormatter: (value: number) => `${value} tx`
    },
    gold: {
      color: '#f59e0b',
      gradientId: 'goldGrad',
      label: 'Gold Intake Weight',
      yAxisFormatter: (value: number) => `${value.toFixed(0)} dwt`,
      tooltipFormatter: (value: number) => `${value.toFixed(2)} dwt`
    }
  };

  const currentConfig = metricConfigs[metric];

  // Custom Apple-style Floating Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg text-left">
          <p className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">{label}</p>
          <p className="text-sm font-black text-zinc-800 dark:text-zinc-50 mt-1">
            {currentConfig.tooltipFormatter(payload[0].value)}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className="border-border/40 bg-zinc-50/50 dark:bg-zinc-950/40 backdrop-blur-md rounded-2xl shadow-xl overflow-hidden">
      {/* Widget Header with dual controls */}
      <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0 pb-6 border-b border-border/20">
        <div>
          <CardTitle className="text-base font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            Performance Analysis
          </CardTitle>
          <CardDescription className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Interactive chart showing company sales volume, transaction volume, and gold intake.
          </CardDescription>
        </div>

        {/* Dynamic Controls Grid */}
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {/* Metric Selector */}
          <div className="inline-flex p-0.5 bg-zinc-100 dark:bg-zinc-900 rounded-lg border border-border/40">
            {(['sales', 'transactions', 'gold'] as MetricType[]).map((m) => (
              <button
                key={m}
                onClick={() => setMetric(m)}
                className={`px-3 py-1 text-[10px] font-extrabold rounded-md transition-all uppercase tracking-wider ${
                  metric === m
                    ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                }`}
              >
                {m === 'gold' ? 'Gold' : m}
              </button>
            ))}
          </div>

          {/* Timeframe Selector */}
          <div className="inline-flex p-0.5 bg-zinc-100 dark:bg-zinc-900 rounded-lg border border-border/40">
            {(['daily', 'weekly', 'monthly', 'yearly'] as PeriodType[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3.5 py-1 text-[10px] font-black rounded-md transition-all uppercase ${
                  period === p
                    ? 'bg-white dark:bg-zinc-800 shadow-sm text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                }`}
              >
                {p === 'daily' && 'D'}
                {p === 'weekly' && 'W'}
                {p === 'monthly' && 'M'}
                {p === 'yearly' && 'Y'}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>

      {/* Chart Canvas Area */}
      <CardContent className="pt-6 px-4 pb-4">
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={activeData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id={currentConfig.gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={currentConfig.color} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={currentConfig.color} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(200,200,200,0.08)" strokeDasharray="3 3" />
              <XAxis 
                dataKey="label" 
                tickLine={false} 
                tickMargin={10} 
                axisLine={false}
                tick={{ fontSize: 9, fontWeight: 'bold', fill: 'currentColor' }}
                className="text-zinc-400 dark:text-zinc-600"
              />
              <YAxis 
                tickFormatter={currentConfig.yAxisFormatter}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 9, fontWeight: 'bold', fill: 'currentColor' }}
                className="text-zinc-400 dark:text-zinc-600"
              />
              <Tooltip content={<CustomTooltip />} />
              <Area 
                type="monotone" 
                dataKey={metric === 'sales' ? 'sales' : metric === 'transactions' ? 'count' : 'dwt'} 
                stroke={currentConfig.color} 
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#${currentConfig.gradientId})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
