'use server';

/**
 * @fileOverview Dashboard metrics generation flow using Genkit.
 *
 * This file defines a Genkit flow for generating key metrics and summaries for an admin dashboard.
 * - `generateDashboardMetrics`: A function to orchestrate the metric generation process.
 * - `DashboardMetricsInput`: The input type for the generateDashboardMetrics function.
 * - `DashboardMetricsOutput`: The return type for the generateDashboardMetrics function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const DashboardMetricsInputSchema = z.object({
  userCount: z.number().describe('Total number of users on the platform.'),
  activeUserCount: z.number().describe('Number of active users in the last week.'),
  averageSessionDuration: z.number().describe('Average session duration in minutes.'),
  totalPosts: z.number().describe('Total number of posts created.'),
  postsLastWeek: z.number().describe('Number of posts created in the last week.'),
  averagePostLength: z.number().describe('Average length of posts in characters.'),
  highestTrafficPage: z.string().describe('The URL of the page with the highest traffic.'),
});
export type DashboardMetricsInput = z.infer<typeof DashboardMetricsInputSchema>;

const DashboardMetricsOutputSchema = z.object({
  summary: z.string().describe('A summary of the key metrics and trends.'),
  chartsData: z.string().describe('Data for charts representing the metrics (e.g., JSON format).'),
});
export type DashboardMetricsOutput = z.infer<typeof DashboardMetricsOutputSchema>;

export async function generateDashboardMetrics(input: DashboardMetricsInput): Promise<DashboardMetricsOutput> {
  return dashboardMetricsFlow(input);
}

const dashboardMetricsPrompt = ai.definePrompt({
  name: 'dashboardMetricsPrompt',
  input: {schema: DashboardMetricsInputSchema},
  output: {schema: DashboardMetricsOutputSchema},
  prompt: `You are an AI assistant specializing in generating summaries and chart data for admin dashboards.

  Based on the following metrics, provide a concise summary of key trends and insights. Also, generate data suitable for rendering charts to visualize these metrics.

  Metrics:
  - Total Users: {{{userCount}}}
  - Active Users (Last Week): {{{activeUserCount}}}
  - Average Session Duration: {{{averageSessionDuration}}} minutes
  - Total Posts: {{{totalPosts}}}
  - Posts Last Week: {{{postsLastWeek}}}
  - Average Post Length: {{{averagePostLength}}} characters
  - Highest Traffic Page: {{{highestTrafficPage}}}

  Instructions:
  1.  **Summary**: Write a brief summary (around 100 words) highlighting the most important trends and insights from the metrics.
  2.  **Chart Data**: Provide sample JSON data suitable for rendering charts. Include data for:
  *   User Growth (Total Users vs. Active Users)
  *   Posts Trend (Total Posts vs. Posts Last Week)
  *   Session Duration
  Ensure the data is well-structured and easy to parse for charting libraries.
`,
});

const dashboardMetricsFlow = ai.defineFlow(
  {
    name: 'dashboardMetricsFlow',
    inputSchema: DashboardMetricsInputSchema,
    outputSchema: DashboardMetricsOutputSchema,
  },
  async input => {
    const {output} = await dashboardMetricsPrompt(input);
    return output!;
  }
);
