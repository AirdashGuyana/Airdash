
'use client';

import { useState, useEffect, useMemo } from 'react';
import { LineChart, Line, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface PriceData {
  price: number;
  time: Date;
}

const POLLING_INTERVAL = 15000; // 15 seconds
const DATA_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/GC=F?interval=1m';
const MAX_DATAPOINTS = 30;

const fetchLiveGoldPrice = async (): Promise<number> => {
    // This is a public Yahoo Finance endpoint. It's not an official API, so it could be unstable,
    // but it's one of the few free options for near-real-time data without an API key.
    // We add a random query parameter to try and bypass browser caching.
    const response = await fetch(`${DATA_URL}&no_cache=${Math.random()}`);
    if (!response.ok) {
        const errorText = await response.text();
        console.error("Yahoo Finance API Error:", errorText);
        throw new Error(`Failed to fetch from Yahoo Finance API: ${response.statusText}`);
    }
    const data = await response.json();
    
    const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;

    if (typeof price !== 'number') {
        console.error("Invalid data format from API:", data);
        throw new Error('Invalid price data format received from the API.');
    }
    
    return price;
};


export function GoldPriceChart() {
  const [data, setData] = useState<PriceData[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const price = await fetchLiveGoldPrice();
        
        setData(currentData => {
            const newDataPoint = { price, time: new Date() };
            // Prevent duplicate prices if the market is not moving
            if (currentData.length > 0 && currentData[currentData.length - 1].price === price) {
                return currentData;
            }
            const nextData = [...currentData, newDataPoint].slice(-MAX_DATAPOINTS);
            return nextData;
        });

        setError(null);
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : 'An unknown error occurred');
      }
    };

    // Fetch initial data immediately
    fetchData();

    // Then fetch data at the specified interval
    const interval = setInterval(fetchData, POLLING_INTERVAL);

    return () => clearInterval(interval);
  }, []);

  const latestPrice = useMemo(() => data.length > 0 ? data[data.length - 1].price : 0, [data]);
  const firstPrice = useMemo(() => data.length > 0 ? data[0].price : 0, [data]);
  const priceChange = useMemo(() => latestPrice - firstPrice, [latestPrice, firstPrice]);
  const isUp = priceChange >= 0;

  if (error) {
    return <div className="text-sm text-destructive px-4 text-center">Could not load live gold price.</div>;
  }
  
  if (data.length === 0) {
      return <div className="text-sm text-muted-foreground animate-pulse">Loading real-time gold price...</div>
  }

  return (
    <div className="flex items-center justify-between gap-4 w-full max-w-md h-full">
        <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span className="font-semibold text-sm whitespace-nowrap">Gold Price (USD/oz)</span>
        </div>
        <div className="flex-1 h-full py-2">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={data}
                    margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                >
                    <Tooltip
                        content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                            return (
                            <div className="rounded-lg border bg-background p-2 shadow-sm">
                                <div className="grid grid-cols-1 gap-2">
                                <div className="flex flex-col">
                                    <span className="text-[0.70rem] uppercase text-muted-foreground">
                                    Price (USD)
                                    </span>
                                    <span className="font-bold text-muted-foreground">
                                    ${payload[0].value?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                                </div>
                            </div>
                            )
                        }

                        return null
                        }}
                    />
                    <YAxis domain={['dataMin - 5', 'dataMax + 5']} hide />
                    <Line
                        type="monotone"
                        dataKey="price"
                        stroke={isUp ? 'hsl(var(--chart-1))' : 'hsl(var(--destructive))'}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        </div>
         <div className="text-right w-24">
            <p className="font-bold text-sm">${latestPrice.toFixed(2)}</p>
            <p className={`text-xs font-medium ${isUp ? 'text-green-600' : 'text-red-600'}`}>
                {isUp ? '+' : ''}{priceChange.toFixed(2)}
            </p>
        </div>
    </div>
  );
}
