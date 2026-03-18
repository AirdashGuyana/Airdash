
'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis, ResponsiveContainer, Cell } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';

export function BillingChargesChart({ data, config }: { data: any[], config: any }) {
  return (
    <ChartContainer config={config} className="h-[300px] w-full">
      <BarChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.5} />
        <XAxis 
            dataKey="month" 
            tickLine={false} 
            tickMargin={10} 
            axisLine={false}
            tick={{ fontSize: 12 }}
        />
        <YAxis 
            tickLine={false} 
            axisLine={false} 
            tick={{ fontSize: 12 }}
            tickFormatter={(value) => `$${value}`}
        />
        <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
        <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill="var(--color-amount)" opacity={0.8 + (index / data.length) * 0.2} />
            ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
