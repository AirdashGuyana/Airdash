
'use client';

import { Line, LineChart, CartesianGrid, XAxis, YAxis, ResponsiveContainer } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
} from '@/components/ui/chart';

export function BillingUsageChart({ data, config }: { data: any[], config: any }) {
  return (
    <ChartContainer config={config} className="h-[280px] w-full">
      <LineChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.4} />
        <XAxis
            dataKey="month"
            tickLine={false}
            tickMargin={10}
            axisLine={false}
            tick={{ fontSize: 11 }}
        />
        <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11 }}
            allowDecimals={false}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line
            type="monotone"
            dataKey="ggbInjections"
            stroke="var(--color-ggbInjections)"
            strokeWidth={2}
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
        />
        <Line
            type="monotone"
            dataKey="fiuDownloads"
            stroke="var(--color-fiuDownloads)"
            strokeWidth={2}
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
        />
        <Line
            type="monotone"
            dataKey="declarationDownloads"
            stroke="var(--color-declarationDownloads)"
            strokeWidth={2}
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
        />
      </LineChart>
    </ChartContainer>
  );
}
