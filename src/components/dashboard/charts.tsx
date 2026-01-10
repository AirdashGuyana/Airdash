'use client';

import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

interface DashboardChartsProps {
  chartData: string;
}

type ParsedChartData = {
    userGrowth: { name: string; total: number; active: number }[];
    postsTrend: { name: string; total: number; thisWeek: number }[];
    sessionDuration: { name: string; duration: number }[];
}

export function DashboardCharts({ chartData }: DashboardChartsProps) {
    let parsedData: ParsedChartData | null = null;
    try {
        // The AI might return JSON in a Markdown code block
        const sanitizedJsonString = chartData.replace(/```json\n|```/g, '').trim();
        parsedData = JSON.parse(sanitizedJsonString);
    } catch (error) {
        console.error("Failed to parse chart data:", error);
        return <div className="text-destructive-foreground bg-destructive p-4 rounded-md">Error parsing chart data. Please check the format.</div>;
    }

    if (!parsedData) {
        return <div>No chart data available.</div>;
    }

    return (
        <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={parsedData.userGrowth}>
                <XAxis
                  dataKey="name"
                  stroke="#888888"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#888888"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `${value}`}
                />
                <Tooltip 
                    cursor={{fill: 'hsl(var(--muted))'}}
                    contentStyle={{
                        background: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 'var(--radius)',
                    }}
                />
                <Legend />
                <Bar dataKey="total" name="Total Users" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="active" name="Active Users" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
