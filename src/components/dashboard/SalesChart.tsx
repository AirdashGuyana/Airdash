
'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';

export default function SalesChart({ data, config }: { data: any[], config: any }) {
  return (
    <ChartContainer config={config} className="h-[250px] w-full">
      <BarChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} tickMargin={10} axisLine={false} />
        <YAxis tickFormatter={(value) => `$${value / 1000}k`} />
        <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
        <Bar dataKey="totalSales" fill="var(--color-totalSales)" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}
