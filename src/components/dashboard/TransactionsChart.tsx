
'use client';

import { Line, LineChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';

export default function TransactionsChart({ data, config }: { data: any[], config: any }) {
  return (
    <ChartContainer config={config} className="h-[250px] w-full">
      <LineChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} tickMargin={10} axisLine={false} />
        <YAxis />
        <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
        <Line type="monotone" dataKey="transactions" stroke="var(--color-transactions)" strokeWidth={2} dot={true} />
      </LineChart>
    </ChartContainer>
  );
}
