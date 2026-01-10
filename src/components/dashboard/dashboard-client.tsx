'use client';

import { useEffect, useState } from 'react';
import {
  generateDashboardMetrics,
  type DashboardMetricsInput,
  type DashboardMetricsOutput,
} from '@/ai/flows/dashboard-metrics-generation';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { MetricCard } from './metric-card';
import { Activity, BarChart, Users, Clock } from 'lucide-react';
import { DashboardCharts } from './charts';
import { Skeleton } from '../ui/skeleton';

// Mock data to feed the AI model
const mockMetricsInput: DashboardMetricsInput = {
  userCount: 12530,
  activeUserCount: 1890,
  averageSessionDuration: 24.5,
  totalPosts: 5421,
  postsLastWeek: 312,
  averagePostLength: 850,
  highestTrafficPage: '/blog/next-js-15-features',
};

export function DashboardClient() {
  const [data, setData] = useState<DashboardMetricsOutput | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const result = await generateDashboardMetrics(mockMetricsInput);
        setData(result);
      } catch (e) {
        console.error(e);
        setError('Failed to generate dashboard metrics.');
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  return (
    <div className="space-y-8">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <MetricCard 
                title="Total Users" 
                value={mockMetricsInput.userCount.toLocaleString()} 
                icon={Users}
                change="+20.1% from last month"
                isLoading={isLoading}
            />
            <MetricCard 
                title="Active Users" 
                value={mockMetricsInput.activeUserCount.toLocaleString()} 
                icon={Activity}
                change="+180.1% from last month"
                isLoading={isLoading}
            />
            <MetricCard 
                title="Total Posts" 
                value={mockMetricsInput.totalPosts.toLocaleString()} 
                icon={BarChart}
                change="+19% from last month"
                isLoading={isLoading}
            />
            <MetricCard 
                title="Avg. Session" 
                value={`${mockMetricsInput.averageSessionDuration} min`} 
                icon={Clock}
                change="+2 since last hour"
                isLoading={isLoading}
            />
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
            <Card className="lg:col-span-4">
                <CardHeader>
                    <CardTitle>Overview</CardTitle>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                        <div className="space-y-4">
                           <Skeleton className="h-[350px] w-full" />
                        </div>
                    ) : error ? (
                        <div className="text-destructive">{error}</div>
                    ) : data ? (
                        <DashboardCharts chartData={data.chartsData} />
                    ) : null}
                </CardContent>
            </Card>
            <Card className="lg:col-span-3">
                 <CardHeader>
                    <CardTitle>AI Summary</CardTitle>
                </CardHeader>
                <CardContent>
                    {isLoading ? (
                         <div className="space-y-2">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-[80%]" />
                         </div>
                    ) : error ? (
                        <div className="text-destructive">{error}</div>
                    ) : data ? (
                        <p className="text-sm text-muted-foreground">{data.summary}</p>
                    ) : null}
                </CardContent>
            </Card>
        </div>
    </div>
  );
}
